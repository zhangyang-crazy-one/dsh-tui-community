import React from 'react'
import type { ChatRow, ToolFileDiff } from '../adapter/ports/channel-view.js'
import { cleanRenderText, flattenPasteInline } from '../channel/sanitize.js'
import { t } from '../i18n.js'
import { stringWidth } from '../ink/stringWidth.js'
import wrapText from '../ink/wrap-text.js'
import { Box, Text, useInput, useTerminalSize } from '../ui.js'
import { isPlainReturnInput } from '../utils/modifiers.js'
import { truncateMiddle } from '../utils/truncateMiddle.js'
import { diffLines } from './messages/AssistantToolUseMessage.js'
import { Select } from './Select.js'

interface FileChange {
  turn: number
  path: string
  diffs: ToolFileDiff[]
}

/** Snapshot the settled cards when the picker opens. Incoming edits cannot move the selection. */
function changedFiles(rows: readonly ChatRow[]): FileChange[] {
  const turns = new Map<number, Map<string, FileChange>>()
  for (const { tool } of rows) {
    if (tool?.status !== 'ok' || tool.turn === undefined || tool.resultView?.card !== 'diff') continue
    const files = turns.get(tool.turn) ?? new Map<string, FileChange>()
    turns.set(tool.turn, files)
    for (const diff of tool.resultView.diffs) {
      const file = files.get(diff.path) ?? { turn: tool.turn, path: diff.path, diffs: [] }
      file.diffs.push(diff)
      files.set(diff.path, file)
    }
  }
  return Array.from(turns.values()).reverse().flatMap(files => Array.from(files.values()))
}

/** Select mounts only the visible labels, so older turns cost no diff computation. */
function FileLabel({ file, width }: { file: FileChange; width: number }): React.ReactNode {
  const stats = React.useMemo(() => {
    let added = 0
    let removed = 0
    for (const line of diffLines(file.diffs)) {
      if (line.tone === 'add') added++
      if (line.tone === 'del') removed++
    }
    return `+${added} -${removed}`
  }, [file])
  const turn = t('changes-turn', { turn: file.turn })
  const path = truncateMiddle(cleanRenderText(file.path, Infinity), width - stringWidth(turn + stats) - 4)
  return <Text>{turn}  {path}  {stats}</Text>
}

/** Read completed file edits from the loaded transcript, including restored history. */
export function ChangesPanel({ rows, onClose }: { rows: readonly ChatRow[]; onClose: () => void }): React.ReactNode {
  const { columns, rows: height } = useTerminalSize()
  const [files] = React.useState(() => changedFiles(rows))
  const [index, setIndex] = React.useState(0)
  const [offset, setOffset] = React.useState<number | null>(null)
  const file = files[index]
  const detail = offset !== null && file !== undefined
  const page = Math.max(1, Math.min(16, height - 10))
  const lines = React.useMemo(() => {
    if (!detail) return []
    return diffLines(file.diffs).flatMap(({ text, tone, suffix = '' }) => {
      const safe = flattenPasteInline((text + suffix).replace(/\t/g, '    '))
      return wrapText(safe, Math.max(1, columns - 2), 'wrap').split('\n').map(text => ({ text, tone }))
    })
  }, [detail, file, columns])
  const last = Math.max(0, lines.length - page)
  const top = Math.min(offset ?? 0, last)
  const open = (next: number) => {
    setIndex(next)
    setOffset(0)
  }
  useInput((input, key, event) => {
    event.stopImmediatePropagation()
    if (key.escape || (key.ctrl && input === 'c')) {
      if (detail) setOffset(null)
      else onClose()
      return
    }
    if (isPlainReturnInput(input, key)) {
      if (files.length === 0) onClose()
      else if (!detail) open(index)
      return
    }
    const delta = key.upArrow || key.wheelUp ? -1 : key.downArrow || key.wheelDown ? 1
      : key.pageUp ? -page : key.pageDown ? page : 0
    const end = detail ? last : files.length - 1
    const next = key.home ? 0 : key.end ? end : (detail ? top : index) + delta
    const bounded = Math.max(0, Math.min(end, next))
    if (detail) setOffset(bounded)
    else setIndex(bounded)
  })

  if (files.length === 0) return <Text dimColor>{t('changes-empty')}</Text>
  return (
    <Box flexDirection="column">
      <Text color="remember" bold wrap="truncate">
        {detail ? truncateMiddle(cleanRenderText(file.path, Infinity), columns - 2) : t('changes-title')}
      </Text>
      {detail ? (
        <Box flexDirection="column">
          {lines.slice(top, top + page).map(({ text, tone }, i) => (
            <Text key={top + i} color={tone === 'add' ? 'diffAddedWord' : tone === 'del' ? 'diffRemovedWord' : undefined}
              dimColor={tone === 'dim'}>{text}</Text>
          ))}
          {lines.length === 0 && <Text dimColor>{t('changes-no-lines')}</Text>}
        </Box>
      ) : (
        <Select
          options={files.map((entry, i) => ({ value: String(i), label: <FileLabel file={entry} width={columns - 6} /> }))}
          focusIndex={index}
          selectedValue={undefined}
          visibleOptionCount={page}
          onPick={open}
        />
      )}
      <Text dimColor wrap="truncate">{t(detail ? 'changes-detail-hint' : 'changes-list-hint')}</Text>
    </Box>
  )
}
