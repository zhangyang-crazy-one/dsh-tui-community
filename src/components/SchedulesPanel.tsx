import React from 'react'
import { Box, ScrollBox, Text, useInput, useTerminalSize, type ScrollBoxHandle } from '../ui.js'
import type { ResumeResult } from '../adapter/ports/channel-view.js'
import type { PreviewEntry } from '../adapter/ports/channel-session.js'
import type { TuiWorkspaceEntry } from '../adapter/ports/channel-workspace.js'
import { cleanScalarText } from '../channel/sanitize.js'
import type { ScheduleDirectory, SubscribeSchedules } from '../dsh-adapter/schedule-scene.js'
import { t } from '../i18n.js'
import wrapText from '../ink/wrap-text.js'
import { sanitizePastedText } from '../utils/inputPaste.js'
import { getGraphemeSegmenter } from '../utils/intl.js'
import { isPlainReturnInput } from '../utils/modifiers.js'
import { draftTarget, linkedSession, nextRun, sameTarget, targetDraft, timingInput, timingText, type Task } from './scheduleFields.js'
import { ScheduleDraftContext, recommendations } from './scheduleDraft.js'

type HistoryPage = Extract<Awaited<ReturnType<ScheduleDirectory['history']>>, { records: unknown }>
type HistoryView = {
  kind: 'history'
  task: Task
  page?: HistoryPage
  index: number
  expanded?: boolean
  load?: { before?: HistoryPage['nextBefore'] }
  error?: string
}
type EditRequest = Parameters<ScheduleDirectory['edit']>[0]
type EditChange = Omit<Extract<EditRequest, { action: 'update' }>, 'id' | 'expectedUpdatedAt'>
const targetFields = ['destination', 'cwd'] as const
const createFields = ['title', 'prompt', 'when', ...targetFields] as const
type Field = typeof createFields[number]
type Draft = Record<Field, string>
const emptyDraft: Draft = { title: '', prompt: '', when: '', destination: '', cwd: '' }
type Form = {
  kind: 'form'
  task?: Task
  field: Field
  draft: Draft
  conflict?: boolean
  picker?: { entries: readonly TuiWorkspaceEntry[]; index: number }
}
type View =
  | { kind: 'list'; task?: undefined }
  | { kind: 'clear'; task?: undefined }
  | { kind: 'detail' | 'delete' | 'run'; task: Task }
  | Form
  | HistoryView

const filters = ['all', 'active', 'paused', 'ended'] as const
const labels = {
  all: 'schedules-all', active: 'schedules-active', paused: 'schedules-paused', ended: 'schedules-ended',
} as const
const fieldLabels = {
  title: 'schedules-name', prompt: 'schedules-prompt', when: 'schedules-when',
  destination: 'schedules-destination', cwd: 'schedules-cwd',
} as const

function backspace(text: string): string {
  const last = text.length === 0 ? undefined : getGraphemeSegmenter().segment(text).containing(text.length - 1)
  return last === undefined ? text : text.slice(0, last.index)
}

function taskDraft(task: Task): Draft {
  return { title: task.title, prompt: task.prompt, when: timingText(task), ...targetDraft(task.target) }
}

function formFields(form: Form): readonly Field[] {
  if (!form.task) return createFields
  return form.field === 'destination' || form.field === 'cwd' ? targetFields : [form.field]
}

function formPatch(task: Task, field: Field, draft: Draft): EditChange['patch'] | undefined {
  if (field === 'destination' || field === 'cwd') {
    const target = draftTarget(draft, task.target)
    return sameTarget(task.target, target) ? undefined : { target }
  }
  const value = draft[field].trim()
  if (value === taskDraft(task)[field]) return undefined
  return field === 'when' ? { timing: timingInput(value) } : { [field]: value }
}

function failure(error: unknown): string {
  return t('schedules-failure', { error: error instanceof Error ? error.message : String(error) })
}

function showDeliveries(view: HistoryView, page: HistoryPage): HistoryView {
  const existing = view.load?.before && view.page ? view.page.records : []
  const records = new Map(existing.map(record => [record.messageId, record]))
  for (const record of page.records) {
    if (!records.has(record.messageId)) records.set(record.messageId, record)
  }
  return {
    kind: 'history', task: view.task, page: { ...page, records: [...records.values()] },
    index: existing.length > 0 && records.size === existing.length ? view.index : existing.length,
  }
}

export function SchedulesPanel({ service, subscribe, close, openSession, previewSession, listWorkspaces }: {
  service: ScheduleDirectory | undefined
  subscribe?: SubscribeSchedules
  close(): void
  openSession(id: string): Promise<ResumeResult>
  previewSession?(id: string): Promise<readonly PreviewEntry[]>
  listWorkspaces?(): Promise<readonly TuiWorkspaceEntry[]>
}): React.ReactNode {
  const { rows, columns } = useTerminalSize()
  const startDraft = React.useContext(ScheduleDraftContext)
  const scroll = React.useRef<ScrollBoxHandle>(null)
  const operation = React.useRef(false)
  const readVersion = React.useRef(0)
  const [busy, setBusy] = React.useState(false)
  const [offline, setOffline] = React.useState(false)
  const [notice, setNotice] = React.useState('')
  const [readError, setReadError] = React.useState('')
  const [tasks, setTasks] = React.useState<readonly Task[]>()
  const [view, setView] = React.useState<View>({ kind: 'list' })
  const [preview, setPreview] = React.useState<{ id: string; entries: readonly PreviewEntry[] }>()
  const [searching, setSearching] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [filterIndex, setFilterIndex] = React.useState(0)
  const [focus, setFocus] = React.useState<Task['id']>()
  const filter = filters[filterIndex] ?? 'all'
  const needle = query.toLowerCase()
  const matches = React.useMemo(() => (tasks ?? []).filter(task => (filter === 'all' || task.status === filter)
    && (!needle || [task.title, task.id, task.prompt, linkedSession(task), ...task.involvedSessionIds]
      .some(value => value?.toLowerCase().includes(needle)))), [tasks, filter, needle])
  const selected = Math.max(0, matches.findIndex(task => task.id === focus))
  const listRows = Math.max(1, rows - 8)
  const offset = Math.max(0, selected - listRows + 1)
  const canClear = service?.deleteInactive && tasks?.some(task => task.status === 'ended')
  const showSuggestions = startDraft && tasks && !matches.length && !needle && (filter === 'all' || filter === 'active')
  const task = view.task
  const current = task && tasks?.find(item => item.id === task.id)
  const fields = view.kind === 'form' ? formFields(view) : []

  React.useEffect(() => {
    if (matches.length && !matches.some(item => item.id === focus)) setFocus(matches[0].id)
  }, [matches, focus])

  // Event reads never lock the keyboard. A newer read (including post-write
  // readback) supersedes every outstanding response from this panel.
  const refresh = React.useCallback(async () => {
    if (!service) return
    const version = ++readVersion.current
    try {
      const catalog = await service.catalog()
      if (readVersion.current !== version) return
      setReadError('')
      setTasks(catalog)
      setView(previous => {
        if (previous.kind !== 'detail' && previous.kind !== 'history') return previous
        const latest = catalog.find(item => item.id === previous.task.id)
        if (!latest) return { kind: 'list' }
        if (previous.kind !== 'history') return { kind: 'detail', task: latest }
        const delivered = latest.lastDelivery?.messageId !== previous.task.lastDelivery?.messageId
        return { ...previous, task: latest, load: delivered ? {} : previous.load }
      })
    } catch (error) {
      if (readVersion.current === version) setReadError(failure(error))
    }
  }, [service])

  React.useEffect(() => {
    if (!service) return
    const off = subscribe?.((connected = true) => {
      setOffline(!connected)
      if (connected) void refresh()
    })
    void refresh()
    return () => {
      off?.()
      readVersion.current++
    }
  }, [service, subscribe, refresh])

  const request = async (work: (client: ScheduleDirectory) => Promise<void>) => {
    if (service === undefined || operation.current) return
    operation.current = true
    setBusy(true)
    setNotice('')
    try {
      await work(service)
    } catch (error) {
      setNotice(failure(error))
    } finally {
      operation.current = false
      setBusy(false)
    }
  }

  const detail = (entry: Task, review?: Form): void => {
    void request(async client => {
      const result = await client.view({ id: entry.id })
      if ('code' in result) {
        if (!review) setView({ kind: 'list' })
        await refresh()
        setNotice(t('schedules-missing'))
      } else if (review) {
        // Rebase only the values edited here. A subsequent Enter is the save.
        const draft = taskDraft(result)
        const previous = taskDraft(entry)
        for (const field of formFields(review)) {
          if (review.draft[field] !== previous[field]) draft[field] = review.draft[field]
        }
        setView({ ...review, task: result, draft, conflict: false })
        setNotice(t('schedules-review'))
      } else {
        setView({ kind: 'detail', task: result })
        setFocus(result.id)
      }
    })
  }

  // A new delivery invalidates an in-flight page without locking navigation.
  const historyLoad = view.kind === 'history' ? view.load : undefined
  const taskId = task?.id
  React.useEffect(() => {
    if (!service || !taskId || !historyLoad) return
    let active = true
    const load = async () => {
      try {
        const page = await service.history({ id: taskId, limit: 20, ...historyLoad })
        if (!active) return
        setView(previous => {
          if (previous.kind !== 'history' || previous.load !== historyLoad) return previous
          if ('code' in page) {
            const error = t(page.code === 'schedule_not_found' ? 'schedules-missing' : 'schedules-history-changed')
            return { ...previous, load: undefined, error }
          }
          return showDeliveries(previous, page)
        })
      } catch (error) {
        if (!active) return
        setView(previous => previous.kind === 'history' && previous.load === historyLoad
          ? { ...previous, load: undefined, error: failure(error) } : previous)
      }
    }
    void load()
    return () => { active = false }
  }, [service, taskId, historyLoad])

  const record = view.kind === 'history' ? view.page?.records[view.index] : undefined
  const promptLines = React.useMemo(() => record?.prompt === undefined ? []
    : wrapText(sanitizePastedText(record.prompt), Math.max(1, columns - 4), 'wrap').split('\n'), [record, columns])

  const open = (id?: string) => {
    if (!id) {
      setNotice(t('schedules-no-session'))
      return
    }
    void request(async () => {
      const result = await openSession(id)
      if (result.ok) close()
      else if (previewSession && (result.reason === 'occupied' || (result.reason === 'failed' && result.code === 'owned-elsewhere'))) {
        const entries = await previewSession(id)
        setPreview({ id, entries })
      } else setNotice(t('schedules-open-failed', { reason: result.reason === 'failed' ? result.error : result.reason }))
    })
  }

  const edit = (entry: Task, change: EditChange | { action: 'delete' }): void => {
    void request(async client => {
      const result = await client.edit({ id: entry.id, expectedUpdatedAt: entry.updatedAt ?? null, ...change })
      if ('code' in result) {
        if (view.kind === 'form') setView({ ...view, conflict: true })
        else setView({ kind: 'detail', task: entry })
        setNotice(t(result.code === 'schedule_conflict' ? 'schedules-conflict' : 'schedules-missing'))
      } else {
        setView('deleted' in result ? { kind: 'list' } : { kind: 'detail', task: result })
      }
      await refresh()
    })
  }

  const saveForm = (form: Form) => {
    const { task, field, draft } = form
    if (task) {
      const patch = formPatch(task, field, draft)
      if (patch) edit(task, { action: 'update', patch })
      else setView({ kind: 'detail', task: current ?? task })
      return
    }
    void request(async client => {
      const created = await client.create({
        title: draft.title.trim(), prompt: draft.prompt.trim(), timing: timingInput(draft.when), target: draftTarget(draft),
      })
      setView({ kind: 'detail', task: created })
      setFocus(created.id)
      await refresh()
    })
  }

  useInput((input, key) => {
    if (operation.current) return
    const enter = isPlainReturnInput(input, key)
    const printable = key.isPasted || (!key.ctrl && !key.meta && !key.super && !key.return && !key.tab)
    const plain = !key.isPasted && !key.ctrl && !key.meta && !key.super
    const step = key.upArrow ? -1 : key.downArrow ? 1 : 0
    if (key.escape && !key.isPasted) {
      setNotice('')
      if (preview) setPreview(undefined)
      else if (searching) setSearching(false)
      else if (view.kind === 'list') close()
      else if (view.kind === 'form' && view.picker) setView({ ...view, picker: undefined })
      else if (view.kind === 'detail' || !current) setView({ kind: 'list' })
      else setView({ kind: 'detail', task: current })
      return
    }
    if (service === undefined) return
    if (key.pageUp || key.pageDown) {
      scroll.current?.scrollBy(key.pageUp ? -listRows : listRows)
      return
    }
    if (preview) {
      if (step) scroll.current?.scrollBy(step)
      else if (plain && input === 'r') open(preview.id)
      return
    }

    if (view.kind === 'form') {
      const { field, draft, picker } = view
      if (view.conflict) {
        if (plain && input === 'r' && view.task) detail(view.task, view)
        return
      }
      if (picker) {
        if (enter) setView({ ...view, draft: { ...draft, cwd: picker.entries[picker.index]!.path }, picker: undefined })
        else if (step) setView({ ...view, picker: { ...picker, index: Math.max(0, Math.min(picker.entries.length - 1, picker.index + step)) } })
        return
      }
      if (enter) return saveForm(view)
      if (key.ctrl && input === 'w' && field === 'cwd' && listWorkspaces) {
        void request(async () => {
          const entries = (await listWorkspaces()).filter(item => item.present)
          if (!entries.length) setNotice(t('schedules-no-workspaces'))
          else setView({ ...view, picker: { entries, index: Math.max(0, entries.findIndex(item => item.path === draft.cwd)) } })
        })
        return
      }
      if (key.tab) {
        const next = (fields.indexOf(field) + fields.length + (key.shift ? -1 : 1)) % fields.length
        setView({ ...view, field: fields[next]! })
        return
      }
      const multiline = field === 'prompt' || field === 'when'
      let edited: string
      if (key.ctrl && input === 'u') edited = ''
      else if (key.backspace || key.delete) edited = backspace(draft[field])
      else if (key.return && key.shift && multiline) edited = draft[field] + '\n'
      else if (printable && input) {
        const text = sanitizePastedText(input)
        edited = draft[field] + (multiline ? text : text.replace(/\n/gu, ' '))
      } else return
      setNotice('')
      setView({ ...view, draft: { ...draft, [field]: edited } })
      return
    }
    if (view.kind === 'clear') {
      if (enter) void request(async client => {
        try {
          const result = await client.deleteInactive!()
          setNotice(t('schedules-cleared', { count: result.deleted }))
        } finally {
          setView({ kind: 'list' })
          await refresh()
        }
      })
      return
    }
    if (view.kind === 'delete') {
      if (enter) edit(view.task, { action: 'delete' })
      return
    }
    if (view.kind === 'run') {
      if (enter) void request(async client => {
        const result = await client.run({ id: view.task.id })
        if ('code' in result) {
          setNotice(t(result.code === 'schedule_not_found' ? 'schedules-missing' : 'schedules-run-pending'))
          return
        }
        setView({ kind: 'detail', task: result })
        await refresh()
        setNotice(t('schedules-run-delivered'))
      })
      return
    }
    if (searching) {
      if (enter) setSearching(false)
      else if (key.ctrl && input === 'u') setQuery('')
      else if (key.backspace || key.delete) setQuery(backspace(query))
      else if (printable && input) setQuery(query + sanitizePastedText(input).replace(/\n/gu, ' '))
      setFocus(undefined)
      return
    }
    if (view.kind === 'list') {
      if (step && matches[selected + step]) setFocus(matches[selected + step]!.id)
      else if (key.tab) {
        setFilterIndex((filterIndex + filters.length + (key.shift ? -1 : 1)) % filters.length)
        setFocus(undefined)
      } else if (plain && input === '/') setSearching(true)
      else if (plain && input === 'r') { setNotice(''); void refresh() }
      else if (plain && input === 'c' && canClear) setView({ kind: 'clear' })
      else if (plain && input === 'n') setView({ kind: 'form', field: 'title', draft: emptyDraft })
      else if (enter && matches[selected]) detail(matches[selected])
      else if (plain && startDraft && (input === 'a' || (showSuggestions && /^[1-8]$/u.test(input)))) {
        const prompt = input === 'a' ? t('schedules-ask') : t(recommendations[Number(input) - 1]!.prompt)
        void request(async () => {
          if (await startDraft(prompt)) close()
          else setNotice(t('schedules-draft-busy'))
        })
      }
      return
    }
    if (!plain) return
    if (view.kind === 'history') {
      if (view.load) return
      if (step && view.page?.records[view.index + step]) {
        setView({ ...view, index: view.index + step, expanded: false })
      } else if (input === 'n' && view.page?.nextBefore !== undefined) {
        setView({ ...view, load: { before: view.page.nextBefore } })
      } else if (input === 'r') setView({ ...view, load: {} })
      else if (input === ' ' && promptLines.length > 2) setView({ ...view, expanded: !view.expanded })
      else if (enter || input === 's') return open(record?.targetSessionId)
      else return
      setNotice('')
      scroll.current?.scrollTo(0)
      return
    }
    const entry = view.task
    if (step) scroll.current?.scrollBy(step)
    else if (input === 'r') detail(entry)
    else if (input === 'h') {
      setNotice('')
      setView({ kind: 'history', task: entry, index: 0, load: {} })
    }
    else if (input === 's') open(entry.target.kind === 'new_once' ? undefined : linkedSession(entry))
    else if (entry.executionActive) setNotice(t('schedules-executing'))
    else if (input === 'd') setView({ kind: 'delete', task: entry })
    else if (input === 'x') {
      if (entry.deliveryFloorEndsAt && Date.parse(entry.deliveryFloorEndsAt) > Date.now()) {
        setNotice(t('schedules-floor', { at: entry.deliveryFloorEndsAt }))
      } else setView({ kind: 'run', task: entry })
    } else if (input === 'p') edit(entry, { action: 'update', patch: { active: entry.status !== 'active' } })
    else if (input === 't' || input === 'i' || input === 'e' || input === 'b') {
      const field = ({ t: 'title', i: 'prompt', e: 'when', b: 'destination' } as const)[input]
      setNotice('')
      setView({ kind: 'form', task: entry, field, draft: taskDraft(entry) })
    }
  })

  const display = (text: string) => cleanScalarText(text, Math.max(1, columns - 4))
  const target = task && linkedSession(task)
  const picker = view.kind === 'form' ? view.picker : undefined
  const start = picker ? Math.max(0, picker.index - Math.floor(listRows / 2) + 1) : 0
  const loading = busy || historyLoad !== undefined || (service && tasks === undefined && !readError)
  const hints = () => {
    if (preview) return t('schedules-preview-keys')
    if (!service) return t('schedules-exit')
    if (searching) return t('schedules-search-keys')
    switch (view.kind) {
      case 'list': return [t('schedules-list-keys'), canClear && t('schedules-clear-key'), startDraft && t('schedules-ask-key')].filter(Boolean).join(' · ')
      case 'detail': return t('schedules-detail-keys')
      case 'form':
        if (view.conflict) return t('schedules-conflict-keys')
        if (picker) return t('schedules-picker-keys')
        if (!view.task) return t('schedules-create-keys')
        return t(fields === targetFields ? 'schedules-target-keys' : 'schedules-edit-keys')
      case 'clear': case 'delete': return t('schedules-delete-keys')
      case 'run': return t('schedules-run-keys')
      case 'history': return t('schedules-history-keys')
    }
  }
  return (
    <Box flexDirection="column" height={rows} paddingX={1}>
      <Text bold>{t('schedules-title')}</Text>
      {preview ? (
        <ScrollBox key="preview" ref={scroll} flexGrow={1}>
          <Box flexDirection="column">
            <Text bold>{t('schedules-preview')}</Text>
            <Text dimColor>{preview.id}</Text>
            {!preview.entries.length && <Text>{t('session-preview-empty')}</Text>}
            {preview.entries.map((entry, index) => (
              <Text key={index} color={entry.role === 'assistant' ? 'accent' : 'suggestion'}>
                {entry.role === 'assistant' ? '✦ ' : '❯ '}{sanitizePastedText(entry.text)}
              </Text>
            ))}
          </Box>
        </ScrollBox>
      ) : service === undefined ? <Text>{t('schedules-unavailable')}</Text> : view.kind === 'list' ? (
        <>
          <Text>{filters.map(item => item === filter ? `[${t(labels[item])}]` : t(labels[item])).join('  ')}</Text>
          <Text dimColor={!searching}>{t('schedules-search', { query: display(query) })}{searching ? '▏' : ''}</Text>
          <Box flexDirection="column" flexGrow={1}>
            {matches.slice(offset, offset + listRows).map((item, index) => (
              <Text key={item.id} color={offset + index === selected ? 'accent' : undefined}>
                {display(`${offset + index === selected ? '›' : ' '} ${t(labels[item.status])}  ${item.title}`)}
              </Text>
            ))}
            {!loading && !readError && matches.length === 0 && <Text dimColor>{t('schedules-empty')}</Text>}
            {showSuggestions && !searching && recommendations.map((item, index) => (
              <Text key={item.title}>{display(`${index + 1}  ${t(item.title)}`)}</Text>
            ))}
          </Box>
        </>
      ) : (
        <ScrollBox key={record?.messageId ?? view.kind} ref={scroll} flexGrow={1}>
          <Box flexDirection="column">
            {task && <Text bold>{display(task.title)}</Text>}
            {task && <Text>{String(task.id)}</Text>}
            {task && <Text>{t('schedules-target', { id: target ?? t('schedules-new-target') })}</Text>}
            {view.kind === 'detail' && (
              <>
                <Text>{t(labels[view.task.status])} · {nextRun(view.task)}</Text>
                {view.task.executionActive && <Text color="warning">{t('schedules-executing')}</Text>}
                {view.task.target.kind === 'new_once' && <Text>{t('schedules-no-session')}</Text>}
                {view.task.target.kind === 'new' && target && <Text>{t('schedules-latest')}</Text>}
                <Text>{t('schedules-rule')} · {view.task.kind}</Text>
                <Text>{sanitizePastedText(timingText(view.task))}</Text>
                <Text>{t('schedules-prompt')}</Text>
                <Text>{sanitizePastedText(view.task.prompt)}</Text>
              </>
            )}
            {picker ? picker.entries.slice(start, start + Math.max(1, Math.floor(listRows / 2))).map((entry, index) => (
              <Box key={entry.id} flexDirection="column">
                <Text color={index + start === picker.index ? 'accent' : undefined}>{display(`${index + start === picker.index ? '›' : ' '} ${entry.title}`)}</Text>
                <Text dimColor>{display(entry.path)}</Text>
              </Box>
            )) : view.kind === 'form' && fields.map(field => (
              <Box key={field} flexDirection="column">
                <Text bold={field === view.field}>{t(fieldLabels[field])}</Text>
                {view.conflict && current && <Text dimColor>{t('schedules-host-value')} {sanitizePastedText(taskDraft(current)[field])}</Text>}
                <Text>{sanitizePastedText(view.draft[field])}{field === view.field ? '▏' : ''}</Text>
                {field === 'cwd' && field === view.field && listWorkspaces && <Text dimColor>{t('schedules-workspace-key')}</Text>}
              </Box>
            ))}
            {view.kind === 'clear' && <Text color="warning">{t('schedules-clear')}</Text>}
            {view.kind === 'delete' && <Text color="warning">{t('schedules-delete')}</Text>}
            {view.kind === 'run' && <Text color="warning">{t('schedules-run')}</Text>}
            {view.kind === 'history' && view.page && (
              <>
                <Text>{t('schedules-history')} {record && `${view.index + 1}/${view.page.records.length}`}</Text>
                {!record ? <Text dimColor>{t('schedules-history-empty')}</Text> : (
                  <>
                    <Text>{t('schedules-occurrence')} {record.scheduledAt}</Text>
                    <Text>{t('schedules-acknowledged')} {record.deliveredAt}</Text>
                    <Text>{record.targetSessionId}</Text>
                    {promptLines.length > 0 && <Text>{(view.expanded ? promptLines : promptLines.slice(0, 2)).join('\n')}</Text>}
                    {promptLines.length > 2 && <Text dimColor>{t(view.expanded ? 'schedules-collapse' : 'schedules-expand')}</Text>}
                  </>
                )}
                {view.page.nextBefore !== undefined ? <Text dimColor>{t('schedules-history-more')}</Text> : (
                  <>
                    {view.page.earlierRecordsUnavailable && <Text dimColor>{t('schedules-history-unavailable')}</Text>}
                    {view.page.earlierRecordsPruned && <Text dimColor>{t('schedules-history-pruned', {
                      days: view.page.retention.days, records: view.page.retention.records,
                    })}</Text>}
                  </>
                )}
              </>
            )}
          </Box>
        </ScrollBox>
      )}
      {offline && <Text color="warning">{t('schedules-offline')}</Text>}
      {readError && <Text>{display(readError)}</Text>}
      {view.kind === 'history' && view.error && !view.load && !preview && <Text>{display(view.error)}</Text>}
      {notice && <Text>{display(notice)}</Text>}
      {loading && <Text dimColor>{t('schedules-loading')}</Text>}
      <Text dimColor>{hints()}</Text>
    </Box>
  )
}
