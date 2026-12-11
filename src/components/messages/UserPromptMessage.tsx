import React from 'react'
import { Box, Text, useInput, useTerminalSize } from '../../ui.js'
import { getLang, t } from '../../i18n.js'
import { POINTER } from '../../terminal-utils/figures.js'
import { stringWidth } from '../../ink/stringWidth.js'
import { wrapWidth } from '../../sessions/format.js'
import type { ClickEvent } from '../../ink/events/click-event.js'
import { foldLongLines } from '../../utils/fold-long-lines.js'
import { maskUserText, userTextSecrets, type UserTextSecret } from './userTextSecrets.js'

type Props = {
  text: string
  /** Adds the top margin between turns. */
  marginTopOnTurn: boolean
  /** Message-selection mode highlight. */
  isSelected?: boolean
  onClick?(event: ClickEvent): void
  expanded?: boolean
}

/**
 * User prompt bubble: `❯ text` in bold userPromptLabel tint with no background
 * fill (Kimi Code style: the user turn gets a distinct bold tint — the
 * kernel-rotated brand colour of the active theme — so it reads apart from
 * assistant text; only selection mode paints a highlight).
 */
export function UserPromptMessage({
  text,
  marginTopOnTurn,
  isSelected = false,
  onClick,
  expanded = true,
}: Props): React.ReactNode {
  const { columns } = useTerminalSize()
  const secrets = React.useMemo(() => userTextSecrets(text), [text])
  const [reveal, setReveal] = React.useState(() => ({ text, starts: new Set<number>() }))
  if (reveal.text !== text) setReveal({ text, starts: new Set<number>() })
  const displayText = React.useMemo(() => maskUserText(text, secrets, reveal.starts), [text, secrets, reveal])
  const lang = getLang()
  const foldable = onClick !== undefined
  const folded = React.useMemo(() => foldable ? foldLongLines(displayText) : null, [foldable, displayText, lang])
  const toggleSecret = (start: number): void => {
    setReveal(previous => {
      const starts = new Set(previous.starts)
      if (starts.has(start)) starts.delete(start)
      else starts.add(start)
      return { text, starts }
    })
  }
  const promptPrefix = `${POINTER} `
  const prefixWidth = stringWidth(promptPrefix)
  // Wrap here instead of letting Ink wrap the whole Text node. Ink starts an
  // automatic continuation at column zero, while a prompt needs a hanging
  // indent for both explicit newlines and width-based visual lines.
  // Leave a small safety margin for the ScrollBox edge/scrollbar. The Text
  // nodes below are explicitly wrapped, so they must never be wrapped again by
  // Ink; a second wrap would move the continuation back to column zero.
  const lines = wrapWidth(expanded ? displayText : folded?.text ?? displayText, Math.max(1, columns - prefixWidth - 3))
  const continuationIndent = ' '.repeat(prefixWidth)
  // No hover tooltip here, deliberately: the message is pre-wrapped so every
  // visual line is already on screen — a float would only repeat visible
  // text, and worse, the card REPLACES the cells it covers, so a drag-copy
  // crossing it yields the tooltip fragment instead of the message.

  return (
    <Box
      flexDirection="column"
      marginTop={marginTopOnTurn ? 1 : 0}
      backgroundColor={isSelected ? 'messageActionsBackground' : undefined}
      paddingRight={1}
      onClick={folded?.hiddenChars ? onClick : undefined}
    >
      {lines.map((line, index) => (
        <Text key={index} color="userPromptLabel" bold wrap="truncate-end">
          {index === 0 ? `${POINTER} ` : continuationIndent}
          {line}
        </Text>
      ))}
      {secrets.length > 0 && (
        <UserSecretControls secrets={secrets} revealed={reveal.starts} onToggle={toggleSecret} isSelected={isSelected} />
      )}
    </Box>
  )
}

function UserSecretControls({ secrets, revealed, onToggle, isSelected }: {
  secrets: readonly UserTextSecret[]
  revealed: ReadonlySet<number>
  onToggle(start: number): void
  isSelected: boolean
}): React.ReactNode {
  const [index, setIndex] = React.useState(0)
  const focusIndex = React.useRef(0)
  const select = (next: number): void => {
    // The next key may arrive in the same input batch as the selection key.
    focusIndex.current = next
    setIndex(next)
  }
  const selectedIndex = Math.min(index, secrets.length - 1)
  useInput((input, key, event) => {
    if (key.isPasted || key.ctrl || key.meta || key.super || key.shift) return
    const current = Math.min(focusIndex.current, secrets.length - 1)
    if (input === 's') onToggle(secrets[current]!.start)
    else if (key.leftArrow) select(Math.max(0, current - 1))
    else if (key.rightArrow) select(Math.min(secrets.length - 1, current + 1))
    else return
    event.stopImmediatePropagation()
  }, { isActive: isSelected })
  return (
    <Box flexDirection="row" flexWrap="wrap" columnGap={1} paddingLeft={2}>
      {secrets.map((secret, index) => (
        <Box key={secret.start} flexShrink={0} onClick={event => {
          if (event.cellIsBlank) return
          event.stopImmediatePropagation()
          select(index)
          onToggle(secret.start)
        }}>
          <Text color={isSelected && index === selectedIndex ? 'accent' : 'subtle'} underline wrap="truncate-end">
            {isSelected ? index === selectedIndex ? '› ' : '  ' : ''}
            {t(revealed.has(secret.start) ? 'transcript-secret-hide' : 'transcript-secret-show', { index: index + 1 })}
          </Text>
        </Box>
      ))}
      {isSelected && <Text dimColor>{t(secrets.length > 1 ? 'transcript-secret-keys-many' : 'transcript-secret-keys')}</Text>}
    </Box>
  )
}
