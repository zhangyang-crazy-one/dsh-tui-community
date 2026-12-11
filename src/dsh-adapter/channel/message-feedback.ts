import type { Context } from '@deepseek-ai/cordis'
import * as sessionApi from '@deepseek-ai/dsh-session'
import type { MessageFeedback, MessageFeedbackTarget } from '../../adapter/ports/message-feedback.js'
import { t } from '../../i18n.js'
import { snapshotLiveSessionEvents } from '../compat/liveSession.js'
import type { DshChannelBinding } from './binding.js'
import type { ChatRow } from './types.js'

/** The public Cordis service can be absent on older Host profiles. */
interface FeedbackItem extends MessageFeedback {
  readonly messageId: string
  readonly version: string
}
type FeedbackResult<T> = { ok: true; value: T } | { ok: false; error: { code: string } }
type FeedbackKey = { sessionId: string; messageId: string }
interface FeedbackService {
  list(request: { sessionId: string }): Promise<FeedbackResult<{ items: readonly FeedbackItem[] }>>
  put(request: FeedbackKey & MessageFeedback & { ifVersion: string | null }): Promise<FeedbackResult<FeedbackItem>>
  delete(request: FeedbackKey & { ifVersion: string }): Promise<FeedbackResult<{ absent: true }>>
}

export function captureMessageFeedback(
  ctx: Context,
  binding: DshChannelBinding,
  row: ChatRow,
): MessageFeedbackTarget | undefined {
  const service = (ctx as { get(name: string): unknown }).get('messageFeedback') as FeedbackService | undefined
  if (service === undefined || row.kind !== 'assistant' || row.streaming || row.messageSeq === undefined) return undefined
  const capture = binding.capture()
  const session = capture.agent.session
  const event = snapshotLiveSessionEvents(session)[row.messageSeq]
  if (event?.type !== 'assistant/message' || event.seq !== row.messageSeq || !sessionApi.isAppendSurfaceEvent(event)) return undefined
  const message = sessionApi.deriveEventMessage(event)
  if (message === null) return undefined
  const key = { sessionId: session.id, messageId: message.id }
  let observed: FeedbackItem | null = null
  const checkCurrent = () => {
    if (!binding.isCurrent(capture)) throw new Error(t('message-feedback-session-changed'))
  }
  return {
    async load() {
      checkCurrent()
      const result = await service.list({ sessionId: key.sessionId })
      checkCurrent()
      if (!result.ok) throw new Error(t('message-feedback-failed', { error: result.error.code }))
      observed = result.value.items.find(item => item.messageId === key.messageId) ?? null
      return observed
    },
    async save(value) {
      checkCurrent()
      if (value === null && observed === null) return null
      const result = value === null
        ? await service.delete({ ...key, ifVersion: observed!.version })
        : await service.put({ ...key, ...value, ifVersion: observed?.version ?? null })
      checkCurrent()
      if (!result.ok) {
        throw new Error(result.error.code === 'version-conflict'
          ? t('message-feedback-conflict')
          : t('message-feedback-failed', { error: result.error.code }))
      }
      observed = 'absent' in result.value ? null : result.value
      return observed
    },
  }
}
