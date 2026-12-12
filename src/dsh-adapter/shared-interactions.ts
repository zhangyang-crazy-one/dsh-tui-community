import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ApprovalOutcome, ApprovalRequest } from '@deepseek-ai/dsh-user-approval'
import type { QuestionAnswer, QuestionRequest } from '../channel/questions.js'

const eventStream = '$events'
const resultMethod = '$events/result'

// The RC.5 host supplies these carrier contracts. Older/standalone profiles
// can lack the services, so the TUI does not require either package at boot.
interface Peer {
  dispose(): Promise<void>
}

interface Connection {
  createPeer(options: { principal: { kind: 'owner' }; interactions: 'answer' }): Peer
  createSharedFetchHandler(channel: '/api'): { fetch(request: Request, peer: Peer): Promise<Response> }
}

interface Gateway {
  wireStream: {
    open(endpoint: string, payload: { args: object }, uplink: AsyncIterable<never>, peer: Peer, signal: AbortSignal): Promise<AsyncIterable<Frame>>
  }
}

interface AppReady {
  onReady(listener: () => void): () => void
}

type ApprovalFields = Pick<ApprovalRequest, 'toolName' | 'reason' | 'callId' | 'displayReason'>
type Frame =
  | { type: 'ready'; clientId: string }
  | { type: 'cancel'; eventId: string }
  | { type: 'emit' }
  | { type: 'waterfall'; eventId: string; agentId: string; event: string; request: Record<string, unknown> }

type Outcome =
  | { kind: 'next' }
  | { kind: 'result'; value: ApprovalOutcome | QuestionAnswer }
  | { kind: 'rejected'; error: { name: string; message: string; code: 'ASK_CANCELLED' } }

interface Answerers {
  agentFor(id: string): Agent | undefined
  readonly agentId: string
  approve(request: ApprovalRequest): Promise<ApprovalOutcome>
  ask(request: QuestionRequest & { agent: Agent }): Promise<QuestionAnswer>
}

/** A local Client on the same Gateway as Web, with an independent lifetime. */
export function mountSharedInteractions(ctx: Context, answerers: Answerers): () => boolean {
  let active: AbortSignal | undefined
  ctx.inject(['connection', 'typertGateway', 'appReady'], child => {
    const connection = child.get('connection') as Connection | undefined
    const gateway = child.get('typertGateway') as Gateway | undefined
    const ready = child.get('appReady') as AppReady | undefined
    if (typeof connection?.createPeer !== 'function' || typeof connection.createSharedFetchHandler !== 'function'
      || typeof gateway?.wireStream?.open !== 'function' || typeof ready?.onReady !== 'function') return

    child.effect(() => {
      const lifetime = new AbortController()
      const unready = ready.onReady(() => {
        void handleEvents(connection, gateway, answerers, lifetime.signal, child, value => {
          if (value && !lifetime.signal.aborted) active = lifetime.signal
          else if (active === lifetime.signal) active = undefined
        })
      })
      return () => {
        lifetime.abort()
        unready()
      }
    })
  })
  return () => active?.aborted === false
}

async function handleEvents(
  connection: Connection,
  gateway: Gateway,
  answerers: Answerers,
  lifetime: AbortSignal,
  ctx: Context,
  setActive: (active: boolean) => void,
): Promise<void> {
  const pending = new Map<string, AbortController>()
  let peer: Peer | undefined
  try {
    if (lifetime.aborted) return
    const localPeer = connection.createPeer({ principal: { kind: 'owner' }, interactions: 'answer' })
    peer = localPeer
    const handler = connection.createSharedFetchHandler('/api')
    const events = await gateway.wireStream.open(eventStream, { args: {} }, (async function* () {})(), peer, lifetime)
    let clientId: string | undefined
    for await (const frame of events) {
      if (lifetime.aborted) break
      if (frame.type === 'ready') {
        clientId = frame.clientId
        setActive(true)
      } else if (frame.type === 'cancel') {
        pending.get(frame.eventId)?.abort()
      } else if (frame.type === 'waterfall' && clientId !== undefined) {
        const controller = new AbortController()
        pending.set(frame.eventId, controller)
        const signal = AbortSignal.any([lifetime, controller.signal])
        void answerAndSend(frame, clientId, signal, request => handler.fetch(request, localPeer))
          .catch(() => {
            if (!signal.aborted) ctx.logger.warn('dsh-tui: could not return a shared interaction result')
          }).finally(() => pending.delete(frame.eventId))
      }
    }
  } catch {
    if (!lifetime.aborted) ctx.logger.warn('dsh-tui: shared interaction stream unavailable')
  } finally {
    setActive(false)
    for (const controller of pending.values()) controller.abort()
    try {
      await peer?.dispose()
    } catch {
      ctx.logger.warn('dsh-tui: could not release the shared interaction Peer')
    }
  }

  async function answerAndSend(
    frame: Extract<Frame, { type: 'waterfall' }>,
    clientId: string,
    signal: AbortSignal,
    send: (request: Request) => Promise<Response>,
  ): Promise<void> {
    const outcome = await present(frame, signal)
    if (signal.aborted) return
    const response = await send(new Request(`http://dsh.internal/api/${resultMethod}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'client-request', rpcId: randomUUID(), method: resultMethod,
        payload: { args: { clientId, eventId: frame.eventId, outcome } },
      }),
      signal,
    }))
    const reply: { result?: { ok?: boolean } } = await response.json()
    if (!response.ok || reply.result?.ok !== true) throw new Error('Gateway refused the interaction outcome')
  }

  async function present(frame: Extract<Frame, { type: 'waterfall' }>, signal: AbortSignal): Promise<Outcome> {
    // The same-process Gateway projects the typed Cordis request, stripping
    // the Agent and signal. Recover those locally, never from Client input.
    try {
      if (frame.event === 'approval/request') {
        const agent = answerers.agentFor(frame.agentId)
        if (agent !== undefined && typeof frame.request.toolName === 'string') {
          const request = frame.request as unknown as ApprovalFields
          return { kind: 'result', value: await answerers.approve({ ...request, agent, signal }) }
        }
      } else if (frame.event === 'user-questions/request' && frame.agentId === answerers.agentId) {
        const agent = answerers.agentFor(frame.agentId)
        const questions = frame.request.questions as QuestionRequest['questions'] | undefined
        if (agent !== undefined && Array.isArray(questions) && questions.length > 0) {
          return { kind: 'result', value: await answerers.ask({ questions, agent, signal }) }
        }
      }
    } catch (error) {
      // Request changes / dismissal is a user decision. A cancelled delivery
      // (another Client already answered) never sends an outcome back.
      if (error instanceof Error && 'code' in error && error.code === 'ASK_CANCELLED') {
        return { kind: 'rejected', error: { name: error.name, message: error.message, code: 'ASK_CANCELLED' } }
      }
      if (!signal.aborted) ctx.logger.warn('dsh-tui: could not present a shared interaction')
    }
    return { kind: 'next' }
  }
}
