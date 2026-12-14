import React from 'react'
import type { FeedbackCategory, MessageFeedback, MessageFeedbackTarget } from '../adapter/ports/message-feedback.js'
import { t } from '../i18n.js'
import { cleanRenderText, flattenPasteInline } from '../channel/sanitize.js'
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
  | { kind: 'note'; rating: MessageFeedback['rating']; category?: FeedbackCategory; previousNote?: string }

export function MessageFeedbackPanel({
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
  if (pane.kind === 'category') {
    return <ExtensionDialog key="category" dialog={{
      key: 'category',
      kind: 'select',
      title: t('message-feedback-category'),
      options: [
        { id: 'none', label: t('message-feedback-no-category') },
        ...CATEGORIES.map(category => ({ id: category, label: t(CATEGORY_LABELS[category]) })),
      ],
    }} onCancel={() => setPane({ kind: 'rating', current: pane.current })} onDecide={value => {
      const category = CATEGORIES.find(item => item === value)
      const previousNote = pane.current?.rating === pane.rating ? pane.current.note : undefined
      setPane({ kind: 'note', rating: pane.rating, category, previousNote })
    }} />
  }
  const initial = flattenPasteInline(pane.previousNote ?? '')
  return (
    <Box flexDirection="column">
      <Text dimColor>{t('message-feedback-disclosure')}</Text>
      <ExtensionDialog key="note" dialog={{
        key: 'note',
        kind: 'input',
        title: t('message-feedback-note'),
        initial,
      }} inputCellLimit={8192} onCancel={onClose} onDecide={value => {
        if (typeof value !== 'string') return
        const note = value === initial ? pane.previousNote : value
        save({
          rating: pane.rating,
          ...(pane.category === undefined ? {} : { category: pane.category }),
          ...(note === undefined || note.trim() === '' ? {} : { note }),
        })
      }} />
    </Box>
  )
}
