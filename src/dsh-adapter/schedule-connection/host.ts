import { randomUUID } from 'node:crypto'
import { lstatSync, unlinkSync } from 'node:fs'
import { chmod } from 'node:fs/promises'
import { createServer } from 'node:http'
import { connect, type Socket } from 'node:net'
import type { Context } from '@deepseek-ai/cordis'
import type { ScheduleCreateRequest, ScheduleEditRequest, ScheduleService } from '@deepseek-ai/dsh-schedule'
import { isRecord, readBody, REQUEST_LIMIT, scheduleMethods, TIMEOUT_MS, validateSocketDirectory } from './protocol.js'

export const name = 'dsh-tui-schedule-host'
export const inject = ['schedule', 'connection', 'appReady']

export interface Config {
  socketPath: string
}

interface Peer {
  dispose(): Promise<void>
}

interface Connection {
  createPeer(options: { principal: { kind: 'owner' }; interactions: 'none' }): Peer
  createSharedFetchHandler(channel: '/api'): { fetch(request: Request, peer: Peer): Promise<Response> }
}

interface AppReady {
  onReady(listener: () => void): () => void
}

// Only the model tools send these envelopes. Schedule owns the actual rule,
// destination and revision checks, just as it does for in-process calls.
function createRequest(value: unknown): value is ScheduleCreateRequest {
  return isRecord(value) && typeof value.title === 'string' && typeof value.prompt === 'string'
    && isRecord(value.timing) && value.timing.kind === 'rrule' && typeof value.timing.rrule === 'string'
}

function editRequest(value: unknown): value is ScheduleEditRequest {
  return isRecord(value) && typeof value.id === 'string'
    && (value.action === 'delete' || (value.action === 'update' && isRecord(value.patch)))
}

export function apply(ctx: Context, { socketPath }: Config): void {
  validateSocketDirectory(socketPath)
  const connection = ctx.get('connection') as Connection
  const appReady = ctx.get('appReady') as AppReady
  const handler = connection.createSharedFetchHandler('/api')
  // A fresh token also invalidates a cursor held across a Host restart.
  let revision = randomUUID()
  const waiting = new Set<() => void>()
  const unsubscribe = ctx.on('schedule/changed', () => {
    revision = randomUUID()
    for (const notify of waiting) notify()
  })
  const server = createServer((incoming, outgoing) => {
    const method = scheduleMethods.find(method => incoming.url === `/${method}`)
    outgoing.setHeader('connection', 'close')
    outgoing.setHeader('content-type', 'application/json')
    if (incoming.method !== 'POST' || method === undefined) {
      outgoing.writeHead(404).end()
      return
    }
    const lifetime = new AbortController()
    outgoing.once('close', () => lifetime.abort())
    outgoing.setTimeout(TIMEOUT_MS, () => outgoing.destroy())
    void (async () => {
      let args: unknown
      try {
        args = JSON.parse(await readBody(incoming, REQUEST_LIMIT))
      } catch {
        outgoing.writeHead(400).end()
        return
      }
      if (!isRecord(args) || lifetime.signal.aborted) {
        outgoing.writeHead(400).end()
        return
      }
      if (method === 'schedule/changed') {
        // A bounded wait leaves the existing HTTP deadlines intact. Comparing
        // before registering covers events between two requests.
        if (args.revision === revision) {
          await new Promise<void>(resolve => {
            const finish = () => {
              waiting.delete(finish)
              clearTimeout(timer)
              resolve()
            }
            const timer = setTimeout(finish, TIMEOUT_MS * 0.7)
            lifetime.signal.addEventListener('abort', finish, { once: true })
            waiting.add(finish)
          })
        }
        if (!lifetime.signal.aborted) outgoing.end(JSON.stringify({ result: { ok: true, value: revision } }))
        return
      }
      // The human Remote routes intentionally omit the caller's Session. The model
      // tools need it for involvement tracking and notification routing.
      if (method === 'schedule/agent-create' || method === 'schedule/agent-edit') {
        const { actorSessionId, request } = args
        if (typeof actorSessionId !== 'string' || actorSessionId.trim() === '') {
          outgoing.writeHead(400).end()
          return
        }
        const actor = actorSessionId as Parameters<ScheduleService['create']>[1]
        try {
          let value
          if (method === 'schedule/agent-create' && createRequest(request)) {
            value = await ctx.schedule.create(request, actor, lifetime.signal)
          } else if (method === 'schedule/agent-edit' && editRequest(request)) {
            value = await ctx.schedule.edit(request, actor, lifetime.signal)
          } else {
            outgoing.writeHead(400).end()
            return
          }
          outgoing.end(JSON.stringify({ result: { ok: true, value } }))
        } catch (error) {
          if (!(error instanceof Error) || error.name !== 'ScheduleInputError' || !('code' in error)) throw error
          const input = { code: 'schedule/input-invalid', details: { code: error.code }, message: error.message }
          outgoing.end(JSON.stringify({ result: { ok: false, error: input } }))
        }
        return
      }
      const peer = connection.createPeer({ principal: { kind: 'owner' }, interactions: 'none' })
      try {
        const response = await handler.fetch(new Request(`http://dsh.internal/api/${method}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args } }),
          signal: lifetime.signal,
        }), peer)
        const body = await response.text()
        outgoing.writeHead(response.status).end(body)
      } finally {
        await peer.dispose()
      }
    })().catch(() => {
      if (!outgoing.headersSent && !outgoing.destroyed) outgoing.writeHead(502).end()
    })
  })
  server.setTimeout(TIMEOUT_MS, socket => socket.destroy())
  let probe: Socket | undefined
  let disposed = false
  const warn = (error: Error) => ctx.logger.warn('Desktop schedules socket failed: %s', error.message)
  server.once('error', (error: NodeJS.ErrnoException) => {
    server.on('error', warn)
    if (disposed || error.code !== 'EADDRINUSE') return warn(error)
    // An interrupted Host can leave a socket inode behind. Never displace a
    // live Host or a different file that appeared while the probe was pending.
    const stale = lstatSync(socketPath, { throwIfNoEntry: false })
    if (!stale?.isSocket() || stale.uid !== process.getuid?.()) return warn(error)
    probe = connect(socketPath)
    probe.setTimeout(TIMEOUT_MS, () => { probe?.destroy(); warn(error) })
    probe.once('connect', () => { probe?.destroy(); warn(error) })
    probe.once('error', (cause: NodeJS.ErrnoException) => {
      if (disposed || cause.code !== 'ECONNREFUSED') return warn(cause)
      try {
        validateSocketDirectory(socketPath)
        const current = lstatSync(socketPath)
        if (current.dev !== stale.dev || current.ino !== stale.ino) return warn(error)
        unlinkSync(socketPath)
        server.listen(socketPath)
      } catch (failure) {
        warn(failure instanceof Error ? failure : error)
      }
    })
  })
  server.once('listening', () => {
    void chmod(socketPath, 0o600).catch(() => {
      ctx.logger.warn('Could not set Desktop schedules socket permissions.')
      server.close()
      server.closeAllConnections()
    })
  })
  const unready = appReady.onReady(() => { server.listen(socketPath) })
  ctx.effect(() => () => {
    disposed = true
    probe?.destroy()
    unsubscribe()
    unready()
    server.close()
    server.closeAllConnections()
  })
}
