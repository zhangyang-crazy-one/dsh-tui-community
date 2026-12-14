import React from 'react'
import type { FeedbackCategory, MessageFeedback, MessageFeedbackTarget, SessionFeedbackTarget } from '../adapter/ports/message-feedback.js'
import { t } from '../i18n.js'
import { cleanRenderText } from '../channel/sanitize.js'
import { Box, Text, useInput } from '../ui.js'
import { ExtensionDialog } from './ExtensionDialog.js'
import { Pane } from './design-system/Pane.js'

const CATEGORY_LABELS = {
  'task-result': 'message-feedback-category-task-result',
  'instruction-following': 'message-feedback-category-instruction-following',
  'product-interaction': 'message-feedback-category-product-interaction',
  'service-stability': 'message-feedback-category-service-stability',
  'resource-cost': 'message-feedback-category-resource-cost',
  'security-privacy-permission': 'message-feedback-category-security-privacy-permission',
  other: 'message-feedback-category-other',
} as const satisfies Record<FeedbackCategory, Parameters<typeof t>[0]>
const CATEGORIES = Object.keys(CATEGORY_LABELS) as FeedbackCategory[]
const RATING_LABELS = {
  positive: 'message-feedback-positive',
  negative: 'message-feedback-negative',
} as const satisfies Record<MessageFeedback['rating'], Parameters<typeof t>[0]>

type FeedbackPane =
  | { kind: 'loading' }
  | { kind: 'saving' }
  | { kind: 'error'; message: string }
  | { kind: 'rating'; current: MessageFeedback | null }
  | { kind: 'category'; rating: MessageFeedback['rating']; current: MessageFeedback | null }

export function FeedbackPanel({ target, onClose }: {
  target: MessageFeedbackTarget | SessionFeedbackTarget
  onClose: () => void
}): React.ReactNode {
  return typeof target === 'function'
    ? <FeedbackForm kind="session" record={target} onClose={onClose} />
    : <MessageFeedbackPanel target={target} onClose={onClose} />
}

function MessageFeedbackPanel({
  target,
  onClose,
}: {
  target: MessageFeedbackTarget
  onClose: () => void
}): React.ReactNode {
  const [pane, setPane] = React.useState<FeedbackPane>({ kind: 'loading' })
  const saving = React.useRef(false)
  const mounted = React.useRef(false)
  const showError = (error: unknown) => {
    if (mounted.current) setPane({ kind: 'error', message: cleanRenderText(error instanceof Error ? error.message : String(error), 180) })
  }
  React.useEffect(() => {
    mounted.current = true
    let active = true
    void target.load().then(current => {
      if (active) setPane({ kind: 'rating', current })
    }, error => {
      if (active) showError(error)
    })
    return () => {
      active = false
      mounted.current = false
    }
  }, [target])

  const save = (value: MessageFeedback | null) => {
    if (saving.current) return
    saving.current = true
    setPane({ kind: 'saving' })
    void target.save(value).then(current => {
      if (mounted.current) setPane({ kind: 'rating', current })
    }, showError).finally(() => { saving.current = false })
  }

  useInput((_input, key) => {
    if (key.escape && pane.kind !== 'saving') onClose()
  }, { isActive: pane.kind === 'loading' || pane.kind === 'error' })

  if (pane.kind === 'loading' || pane.kind === 'saving') {
    return <Pane color="permission"><Text>{t(pane.kind === 'loading' ? 'message-feedback-loading' : 'message-feedback-saving')}</Text></Pane>
  }
  if (pane.kind === 'error') {
    return <Pane color="permission"><Text color="error">{pane.message}</Text><Text dimColor>{t('statusline-hint-select')}</Text></Pane>
  }
  if (pane.kind === 'rating') {
    const current = pane.current?.rating
    const category = pane.current?.category
    const note = pane.current?.note
    const description = [category === undefined ? undefined : t(CATEGORY_LABELS[category]), note]
      .filter(Boolean).join(' · ')
    const title = current === undefined
      ? t('message-feedback-title')
      : t('message-feedback-current', { rating: t(RATING_LABELS[current]) })
    return <ExtensionDialog key="rating" dialog={{
      key: 'rating',
      kind: 'select',
      title,
      options: [
        ...(['positive', 'negative'] as const).map(rating => ({
          id: rating,
          label: t(RATING_LABELS[rating]),
          ...(current === rating && description !== '' ? { description: cleanRenderText(description, 150) } : {}),
        })),
        ...(current === undefined ? [] : [{ id: 'remove', label: t('message-feedback-remove') }]),
      ],
    }} onCancel={onClose} onDecide={value => {
      if (value === 'positive' || value === 'negative') {
        setPane({ kind: 'category', rating: value, current: pane.current })
      }
      if (value === 'remove') save(null)
    }} />
  }
  return <FeedbackForm
    kind="message"
    rating={pane.rating}
    previousNote={pane.current?.rating === pane.rating ? pane.current.note : undefined}
    onBack={() => setPane({ kind: 'rating', current: pane.current })}
    onClose={onClose}
    save={save}
  />
}

type FeedbackFormProps = { onClose: () => void } & (
  | { kind: 'session'; record: SessionFeedbackTarget }
  | { kind: 'message'; rating: MessageFeedback['rating']; previousNote?: string; onBack: () => void; save: (value: MessageFeedback) => void }
)

function FeedbackForm(props: FeedbackFormProps): React.ReactNode {
  const [draft, setDraft] = React.useState<{ category?: FeedbackCategory; note?: string; error?: string }>()
  const [saving, setSaving] = React.useState(false)
  // Repeated Enter in a single input chunk runs before React can commit.
  const pending = React.useRef(false)
  const mounted = React.useRef(true)
  React.useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  if (saving) return <Pane color="permission"><Text>{t('session-feedback-saving')}</Text></Pane>
  if (draft === undefined) {
    return <ExtensionDialog key="category" dialog={{
      key: 'category',
      kind: 'select',
      title: t(props.kind === 'session' ? 'session-feedback-title' : 'message-feedback-category'),
      options: [
        { id: 'none', label: t('message-feedback-no-category') },
        ...CATEGORIES.map(category => ({ id: category, label: t(CATEGORY_LABELS[category]) })),
      ],
    }} onCancel={props.kind === 'session' ? props.onClose : props.onBack} onDecide={value => {
      const category = CATEGORIES.find(item => item === value)
      setDraft({ category, note: props.kind === 'message' ? props.previousNote : undefined })
    }} />
  }
  const submit = (value: string) => {
    if (pending.current) return
    const category = draft.category === undefined ? {} : { category: draft.category }
    if (props.kind === 'message') {
      props.save({ rating: props.rating, ...category, ...(value.trim() ? { note: value } : {}) })
      return
    }
    pending.current = true
    setSaving(true)
    const text = value.trim()
    void props.record({ ...category, ...(text ? { text } : {}) }).then(() => {
      if (mounted.current) props.onClose()
    }, reason => {
      if (!mounted.current) return
      pending.current = false
      setSaving(false)
      const error = cleanRenderText(reason instanceof Error ? reason.message : String(reason), 180)
      setDraft({ ...draft, note: value, error })
    })
  }
  return (
    <Box flexDirection="column">
      <Text dimColor>{t('message-feedback-disclosure')}</Text>
      {draft.error && <Text color="error">{t('session-feedback-failed', { error: draft.error })}</Text>}
      <ExtensionDialog key="note" dialog={{
        key: 'note',
        kind: 'input',
        title: t('message-feedback-note'),
        initial: draft.note ?? '',
      }} multiline inputCellLimit={8192} onCancel={() => { if (!pending.current) props.onClose() }} onDecide={value => {
        if (typeof value === 'string') submit(value)
      }} />
    </Box>
  )
}
