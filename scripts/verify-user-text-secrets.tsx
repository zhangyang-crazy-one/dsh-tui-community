/**
 * Terminal credential masking regression, exercised through MessageList.
 * Run after compile: node --import tsx/esm scripts/verify-user-text-secrets.tsx
 */
import './lib/fake-home.mjs'
import assert from 'node:assert/strict'
import { PassThrough, Writable } from 'node:stream'
import React from 'react'
import xterm from '@xterm/headless'
import { MessageList } from '../src/components/MessageList.js'
import { maskUserText, userTextSecrets } from '../src/components/messages/userTextSecrets.js'
import type { ChatRow } from '../src/adapter/ports/channel-view.js'
import { setLang } from '../src/i18n.js'
import { AlternateScreen, render } from '../src/ui.js'
import { findText, settled, viewportLines } from './lib/term-test.mjs'

setLang('en')
const { Terminal } = xterm
const first = 'syntheticValue951'
const second = 'syntheticValue462'
const replacement = 'syntheticValue817'
const mask = '*'.repeat(first.length)
const makeText = (value: string) => `postgres://fixture:${value}@unit.invalid/a\nredis://fixture:${second}@unit.invalid/b`
const text = makeText(first)
const ranges = userTextSecrets(text)
assert.equal(ranges.length, 2, 'two URI passwords recognized')
assert.equal(maskUserText(text).split(mask).length - 1, 2, 'a queued preview masks both passwords')
assert.equal(maskUserText('password=sample'), 'password=sample', 'free-form assignments follow the Desktop matcher')
const keyBlock = ['-----BEGIN PRIVATE KEY-----', 'synthetic-body', '-----END PRIVATE KEY-----'].join('\n')
const keyMask = maskUserText(keyBlock)
assert.ok(keyMask.includes('-----BEGIN PRIVATE KEY-----\n') && keyMask.includes('\n-----END PRIVATE KEY-----')
  && !keyMask.includes('synthetic-body'), 'key blocks retain their boundaries and line breaks')

async function verify(cols: number, fullscreen: boolean): Promise<void> {
  const rows = 16
  const terminal = new Terminal({ cols, rows, allowProposedApi: true })
  const screen = () => viewportLines(terminal).join('\n')
  class Output extends Writable {
    columns = cols
    rows = 16
    isTTY = true
    _write(chunk: unknown, _encoding: BufferEncoding, callback: () => void) { terminal.write(String(chunk), callback) }
  }
  class Input extends PassThrough {
    isTTY = true
    setRawMode() { return this }
    ref() { return this }
    unref() { return this }
  }
  const stdin = new Input()
  const node = (message: ChatRow) => {
    const list = <MessageList rows={[message]} expanded={false} expandedRows={new Set()} selectedId={message.id}
      onToggleRow={() => {}} model="test" showAll onToggleAll={() => {}} historyPaintEnabled={false}
      scrollHandle={null} registerRowRef={() => {}} />
    return fullscreen ? <AlternateScreen>{list}</AlternateScreen> : list
  }
  const message: ChatRow = { id: 1, kind: 'user', text }
  const app = await render(node(message), { stdin, stdout: new Output(), patchConsole: false, exitOnCtrlC: false })
  const masked = () => screen().includes('Show secret 1') && screen().includes('Show secret 2')
    && !screen().replace(/\s/gu, '').includes(first) && !screen().replace(/\s/gu, '').includes(second)
  try {
    assert.ok(await settled(masked), 'both values start masked after wrapping')
    if (fullscreen) {
      const target = findText(terminal, 'Show secret 2')
      assert.ok(target, 'the second reveal button is visible')
      const col = target.col + 1
      const row = target.row + 1
      stdin.write(`\x1b[<0;${col};${row}M\x1b[<0;${col};${row}m`)
    } else {
      stdin.write('\x1b[C')
      assert.ok(await settled(() => screen().includes('› Show secret 2')), 'focus moves to the second control')
      stdin.write('s')
    }
    assert.ok(await settled(() => screen().includes('Hide secret 2')
      && screen().replace(/\s/gu, '').includes(second) && !screen().replace(/\s/gu, '').includes(first)), 'only the selected value is revealed')
    stdin.write('s')
    assert.ok(await settled(masked), 'keyboard hides the previously revealed value')
    stdin.write('\x1b[D')
    assert.ok(await settled(() => screen().includes('› Show secret 1')), 'focus moves to the first control')
    stdin.write('s')
    assert.ok(await settled(() => screen().includes('Hide secret 1')), 'the other value can be revealed independently')
    app.rerender(node({ ...message, text: makeText(replacement) }))
    assert.ok(await settled(() => masked() && !screen().replace(/\s/gu, '').includes(replacement)), 'replacement text starts masked')
    assert.equal(message.text, text, 'presentation leaves the source row intact')
  } finally {
    app.unmount()
    terminal.dispose()
  }
}

await verify(72, true)
await verify(32, false)
console.log('user text secrets OK: matcher, narrow inline keyboard, fullscreen mouse, concealment reset')
