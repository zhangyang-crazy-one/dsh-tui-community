import { randomUUID } from 'node:crypto'
import { chmod } from 'node:fs/promises'
import { createServer, type Socket } from 'node:net'
import type { Context } from '@deepseek-ai/cordis'
import { isRecord, MAX_COMMAND_BYTES, readMessages, requirePrivateSocketDirectory, writeMessage } from './wire.js'

export const name = 'dsh-tui-terminal-handoff'
export const inject = ['connection', 'typertGateway', 'appReady']

export interface Config {
  /** Absolute Unix socket path in a directory accessible only to its owner. */
  socketPath: string
}

interface Peer {
  dispose(): Promise<void>
}

interface Connection {
  createPeer(options: { principal: { kind: 'owner' }; interactions: 'none' }): Peer
  createSharedFetchHandler(channel: '/api'): { fetch(request: Request, peer: Peer): Promise<Response> }
}

interface Gateway {
  wireStream: {
    open(endpoint: string, payload: object, uplink: AsyncIterable<unknown>, peer: Peer, signal: AbortSignal): Promise<AsyncIterable<object>>
  }
}

interface AppReady {
  onReady(listener: () => void): () => void
}

/** Offer only list and attach operations on this Host's existing PTYs. */
export function apply(ctx: Context, config: Config): void {
  const { socketPath } = config
  requirePrivateSocketDirectory(socketPath)
  const connection = ctx.get('connection') as Connection
  const gateway = ctx.get('typertGateway') as Gateway
  const appReady = ctx.get('appReady') as AppReady
  const clients = new Set<Socket>()
  let disposed = false
  const server = createServer(socket => {
    clients.add(socket)
    const lifetime = new AbortController()
    socket.on('error', () => lifetime.abort())
    socket.once('close', () => {
      clients.delete(socket)
      lifetime.abort()
    })
    socket.setTimeout(10_000, () => socket.destroy())
    void serve(socket, connection, gateway, lifetime.signal).catch(() => {
      if (!lifetime.signal.aborted) {
        return writeMessage(socket, { type: 'error', message: 'The Host could not open that terminal handoff.' })
      }
    }).catch(() => undefined).finally(() => socket.end())
  })
  server.on('error', error => ctx.logger.warn('Terminal handoff socket failed: %s', error.message))
  const unready = appReady.onReady(() => {
    if (disposed || server.listening) return
    server.listen(socketPath, () => {
      void chmod(socketPath, 0o600).catch(() => {
        ctx.logger.warn('Could not set terminal handoff socket permissions.')
        server.close()
        for (const client of clients) client.destroy()
      })
    })
  })
  ctx.effect(() => () => {
    disposed = true
    unready()
    server.close()
    for (const client of clients) client.destroy()
  })
}

async function serve(socket: Socket, connection: Connection, gateway: Gateway, signal: AbortSignal): Promise<void> {
  const requests = readMessages(socket, MAX_COMMAND_BYTES)
  const { value: request } = await requests.next()
  if (!isRecord(request) || typeof request.sessionId !== 'string' || request.sessionId === ''
    || (request.type !== 'list' && request.type !== 'attach')) {
    throw new Error('A session and a terminal handoff operation are required.')
  }
  socket.setTimeout(0)
  const peer = connection.createPeer({ principal: { kind: 'owner' }, interactions: 'none' })
  try {
    if (request.type === 'list') {
      const method = 'terminal/list'
      const handler = connection.createSharedFetchHandler('/api')
      const response = await handler.fetch(new Request(`http://dsh.internal/api/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: 'client-request', rpcId: randomUUID(), method, payload: { args: { sessionId: request.sessionId } },
        }),
        signal,
      }), peer)
      const result = (await response.json() as { result?: { ok?: boolean; value?: unknown } }).result
      if (!response.ok || result?.ok !== true || !Array.isArray(result.value)) throw new Error('Terminal list unavailable.')
      await writeMessage(socket, { type: 'list', terminals: result.value })
      return
    }
    if (typeof request.terminalId !== 'string' || request.terminalId === '') throw new Error('Terminal identity required.')
    const frames = await gateway.wireStream.open(
      'terminal/attach',
      { args: { agentId: request.sessionId, id: request.terminalId } },
      requests,
      peer,
      signal,
    )
    for await (const frame of frames) {
      await writeMessage(socket, frame)
    }
  } finally {
    await peer.dispose()
  }
}
