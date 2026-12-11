import React from 'react'
import { Box, ScrollBox, Text, useInput, useTerminalSize, type ScrollBoxHandle } from '../ui.js'
import type { ResumeResult } from '../adapter/ports/channel-view.js'
import { cleanScalarText } from '../channel/sanitize.js'
import type { ScheduleDirectory } from '../dsh-adapter/schedule-scene.js'
import { t } from '../i18n.js'
import { sanitizePastedText } from '../utils/inputPaste.js'
import { getGraphemeSegmenter } from '../utils/intl.js'
import { isPlainReturnInput } from '../utils/modifiers.js'

type Task = Awaited<ReturnType<ScheduleDirectory['catalog']>>[number]
type HistoryPage = Extract<Awaited<ReturnType<ScheduleDirectory['history']>>, { records: unknown }>
type EditRequest = Parameters<ScheduleDirectory['edit']>[0]
type EditChange = Omit<Extract<EditRequest, { action: 'update' }>, 'id' | 'expectedUpdatedAt'>
type EditField = 'title' | 'prompt' | 'rrule'
type View =
  | { kind: 'list' }
  | { kind: 'detail' | 'delete'; task: Task }
  | { kind: 'history'; task: Task; page: HistoryPage }
  | { kind: 'edit'; task: Task; field: EditField; draft: string }

const filters = ['all', 'active', 'paused', 'ended'] as const
const labels = {
  all: 'schedules-all',
  active: 'schedules-active',
  paused: 'schedules-paused',
  ended: 'schedules-ended',
} as const
const fieldLabels = {
  title: 'schedules-name',
  prompt: 'schedules-prompt',
  rrule: 'schedules-rule',
} as const

function backspace(text: string): string {
  const last = text.length === 0 ? undefined : getGraphemeSegmenter().segment(text).containing(text.length - 1)
  return last === undefined ? text : text.slice(0, last.index)
}

function updateField(field: EditField, draft: string): EditChange {
  const patch = field === 'rrule' ? { timing: { kind: 'rrule' as const, rrule: draft } } : { [field]: draft }
  return { action: 'update', patch }
}

export function SchedulesPanel({ service, close, openSession }: {
  service: ScheduleDirectory | undefined
  close(): void
  openSession(id: string): Promise<ResumeResult>
}): React.ReactNode {
  const { rows, columns } = useTerminalSize()
  const scroll = React.useRef<ScrollBoxHandle>(null)
  const operation = React.useRef(false)
  const [busy, setBusy] = React.useState(false)
  const [notice, setNotice] = React.useState('')
  const [tasks, setTasks] = React.useState<readonly Task[]>([])
  const [view, setView] = React.useState<View>({ kind: 'list' })
  const [searching, setSearching] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [filterIndex, setFilterIndex] = React.useState(0)
  const [focus, setFocus] = React.useState(0)
  const filter = filters[filterIndex] ?? 'all'
  const matches = tasks.filter(task => (filter === 'all' || task.status === filter)
    && `${task.title} ${task.id}`.toLowerCase().includes(query.toLowerCase()))
  const selected = Math.max(0, Math.min(focus, matches.length - 1))
  const listRows = Math.max(1, rows - 7)
  const offset = Math.max(0, selected - listRows + 1)

  const request = React.useCallback(async (work: (client: ScheduleDirectory) => Promise<void>) => {
    if (service === undefined || operation.current) return
    operation.current = true
    setBusy(true)
    setNotice('')
    try {
      await work(service)
    } catch (error) {
      setNotice(t('schedules-failure', { error: error instanceof Error ? error.message : String(error) }))
    } finally {
      operation.current = false
      setBusy(false)
    }
  }, [service])

  React.useEffect(() => {
    void request(async client => setTasks(await client.catalog()))
  }, [request])

  const detail = (task: Task): void => {
    void request(async client => {
      const result = await client.view({ id: task.id })
      if ('code' in result) {
        setView({ kind: 'list' })
        setTasks(await client.catalog())
        setNotice(t('schedules-missing'))
      } else {
        setView({ kind: 'detail', task: result })
      }
    })
  }

  const history = (task: Task, before?: HistoryPage['nextBefore']): void => {
    void request(async client => {
      const page = await client.history({ id: task.id, limit: 12, ...(before === undefined ? {} : { before }) })
      if ('code' in page) {
        setNotice(t(page.code === 'schedule_not_found' ? 'schedules-missing' : 'schedules-history-changed'))
      } else {
        setView({ kind: 'history', task, page })
        scroll.current?.scrollTo(0)
      }
    })
  }

  const edit = (task: Task, change: EditChange | { action: 'delete' }): void => {
    void request(async client => {
      const result = await client.edit({ id: task.id, expectedUpdatedAt: task.updatedAt ?? null, ...change })
      if ('code' in result) {
        setView({ kind: 'detail', task })
        setNotice(t(result.code === 'schedule_conflict' ? 'schedules-conflict' : 'schedules-missing'))
        return
      }
      setView('deleted' in result ? { kind: 'list' } : { kind: 'detail', task: result })
      setTasks(await client.catalog())
    })
  }

  useInput((input, key) => {
    if (operation.current) return
    const enter = isPlainReturnInput(input, key)
    const printable = key.isPasted || (!key.ctrl && !key.meta && !key.super && !key.return && !key.tab)
    const plain = !key.isPasted && !key.ctrl && !key.meta && !key.super
    const task = view.kind === 'list' ? matches[selected] : view.task
    const target = task !== undefined && task.target.kind !== 'new' ? task.target.sessionId : undefined

    if (key.escape && !key.isPasted) {
      setNotice('')
      if (searching) setSearching(false)
      else if (view.kind === 'list') close()
      else if (view.kind === 'detail') setView({ kind: 'list' })
      else setView({ kind: 'detail', task: view.task })
      return
    }
    if (service === undefined) return

    if (view.kind === 'edit') {
      if (enter) edit(view.task, updateField(view.field, view.draft))
      else if (key.ctrl && input === 'u') setView({ ...view, draft: '' })
      else if (key.backspace || key.delete) setView({ ...view, draft: backspace(view.draft) })
      else if (key.return && key.shift && view.field !== 'title') setView({ ...view, draft: view.draft + '\n' })
      else if (printable && input) {
        const text = sanitizePastedText(input)
        setView({ ...view, draft: view.draft + (view.field === 'title' ? text.replace(/\n/gu, ' ') : text) })
      }
      return
    }
    if (view.kind === 'delete') {
      if (enter) edit(view.task, { action: 'delete' })
      return
    }
    if (searching) {
      if (enter) setSearching(false)
      else if (key.backspace || key.delete) setQuery(backspace(query))
      else if (printable && input) setQuery(query + sanitizePastedText(input).replace(/\n/gu, ' '))
      setFocus(0)
      return
    }
    if (view.kind === 'list') {
      if (key.upArrow) setFocus(Math.max(0, selected - 1))
      else if (key.downArrow && selected + 1 < matches.length) setFocus(selected + 1)
      else if (key.tab) {
        setFilterIndex((filterIndex + filters.length + (key.shift ? -1 : 1)) % filters.length)
        setFocus(0)
      } else if (plain && input === '/') setSearching(true)
      else if (plain && input === 'r') void request(async client => setTasks(await client.catalog()))
      else if (plain && input === 'n') setNotice(t('schedules-create'))
      else if (enter && task !== undefined) detail(task)
      return
    }
    if (key.upArrow || key.downArrow) scroll.current?.scrollBy(key.upArrow ? -1 : 1)
    if (!plain) return
    if (view.kind === 'history') {
      if (input === 'n' && view.page.nextBefore !== undefined) history(view.task, view.page.nextBefore)
      return
    }
    const entry = view.task
    if (input === 'r') detail(entry)
    else if (input === 'h') history(entry)
    else if (input === 'd') setView({ kind: 'delete', task: entry })
    else if (input === 'p') edit(entry, { action: 'update', patch: { active: entry.status !== 'active' } })
    else if (input === 's' && target !== undefined) {
      void request(async () => {
        const result = await openSession(target)
        if (result.ok) close()
        else setNotice(t('schedules-open-failed', { reason: result.reason === 'failed' ? result.error : result.reason }))
      })
    } else if (input === 't' || input === 'i' || input === 'e') {
      const field = input === 't' ? 'title' : input === 'i' ? 'prompt' : 'rrule'
      const draft = field === 'rrule' ? (entry.kind === 'rrule' ? entry.rrule : '') : entry[field]
      setView({ kind: 'edit', task: entry, field, draft })
    }
  })

  const display = (text: string) => cleanScalarText(text, Math.max(1, columns - 4))
  const displayLines = (text: string) => sanitizePastedText(text)
  const task = view.kind === 'list' ? undefined : view.task
  const target = task === undefined || task.target.kind === 'new' ? undefined : task.target.sessionId
  return (
    <Box flexDirection="column" height={rows} paddingX={1}>
      <Text bold>{t('schedules-title')}</Text>
      {service === undefined ? <Text>{t('schedules-unavailable')}</Text> : view.kind === 'list' ? (
        <>
          <Text>{filters.map(item => item === filter ? `[${t(labels[item])}]` : t(labels[item])).join('  ')}</Text>
          <Text dimColor={!searching}>{t('schedules-search', { query: display(query) })}{searching ? '▏' : ''}</Text>
          <Box flexDirection="column" flexGrow={1}>
            {matches.slice(offset, offset + listRows).map((item, index) => (
              <Text key={item.id} color={offset + index === selected ? 'accent' : undefined}>
                {display(`${offset + index === selected ? '›' : ' '} ${t(labels[item.status])}  ${item.title}`)}
              </Text>
            ))}
            {!busy && !notice && matches.length === 0 && <Text dimColor>{t('schedules-empty')}</Text>}
          </Box>
        </>
      ) : (
        <ScrollBox key={view.kind} ref={scroll} flexGrow={1}>
          <Box flexDirection="column">
            {task !== undefined && <Text bold>{display(task.title)}</Text>}
            {task !== undefined && <Text>{String(task.id)}</Text>}
            {task !== undefined && <Text>{t('schedules-target', { id: target ?? t('schedules-new-target') })}</Text>}
            {view.kind === 'detail' && (
              <>
                <Text>{t(labels[view.task.status])} · {view.task.scheduledAt}</Text>
                <Text>{t('schedules-rule')} · {view.task.kind}</Text>
                {view.task.kind === 'rrule' && <Text>{displayLines(view.task.rrule)}</Text>}
                <Text>{t('schedules-prompt')}</Text>
                <Text>{displayLines(view.task.prompt)}</Text>
              </>
            )}
            {view.kind === 'edit' && (
              <>
                <Text>{t(fieldLabels[view.field])}</Text>
                <Text>{displayLines(view.draft)}▏</Text>
              </>
            )}
            {view.kind === 'delete' && <Text color="warning">{t('schedules-delete')}</Text>}
            {view.kind === 'history' && (
              <>
                <Text>{t('schedules-history')}</Text>
                {view.page.records.length === 0 && <Text dimColor>{t('schedules-history-empty')}</Text>}
                {view.page.records.map(record => (
                  <Box key={record.messageId} flexDirection="column" marginBottom={1}>
                    <Text>{record.deliveredAt} · {record.targetSessionId}</Text>
                    {record.prompt !== undefined && <Text>{displayLines(record.prompt)}</Text>}
                  </Box>
                ))}
                {view.page.earlierRecordsUnavailable && <Text dimColor>{t('schedules-history-unavailable')}</Text>}
                {view.page.earlierRecordsPruned && <Text dimColor>{t('schedules-history-pruned')}</Text>}
                {view.page.nextBefore !== undefined && <Text dimColor>{t('schedules-history-more')}</Text>}
              </>
            )}
          </Box>
        </ScrollBox>
      )}
      {notice && <Text>{display(notice)}</Text>}
      {busy && <Text dimColor>{t('schedules-loading')}</Text>}
      <Text dimColor>
        {t(service === undefined ? 'schedules-exit'
          : searching ? 'schedules-search-keys'
            : view.kind === 'list' ? 'schedules-list-keys'
              : view.kind === 'detail' ? 'schedules-detail-keys'
                : view.kind === 'edit' ? 'schedules-edit-keys'
                  : view.kind === 'delete' ? 'schedules-delete-keys'
                    : 'schedules-exit')}
      </Text>
    </Box>
  )
}
