/** Real Chat keys and projection, feeding the official Feedback service through an in-memory persistence fixture. */
import './lib/fake-home.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PassThrough, Writable } from 'node:stream'
import React from 'react'
import { Context } from '@deepseek-ai/cordis'
import * as feedbackCommand from '@deepseek-ai/dsh-command-feedback'
import CommandRuntime from '@deepseek-ai/dsh-commands'
import { createAssistantMessage } from '@deepseek-ai/dsh-llm'
import FeedbackService from '@deepseek-ai/dsh-message-feedback'
import { createScope } from '@deepseek-ai/dsh-scope'
import { SessionId, SessionSeq, type SessionEvent } from '@deepseek-ai/dsh-session'
import { EXTENSION_GRANTS_FILE } from '../src/adapter/standard/grants.js'
import { PermissionStore } from '../src/channel/permissions.js'
import { QuestionStore } from '../src/channel/questions.js'
import { createChannel } from '../src/dsh-adapter/channel.js'
import { setLang } from '../src/i18n.js'
import { Chat } from '../src/screens/Chat.js'
import { AlternateScreen, render } from '../src/ui.js'
import { DATA_DIR } from '../src/utils/paths.js'
import { createSession, sessionLayer } from './lib/dsh-runtime.mjs'
import { snapshotLiveSessionEvents } from '../src/dsh-adapter/compat/liveSession.js'
import { settled, viewportLines } from './lib/term-test.mjs'

const { Terminal } = await import('@xterm/headless')
setLang('en')

async function run(columns: number, fullscreen: boolean): Promise<void> {
  const ctx = new Context()
  const id = SessionId('session-message-feedback-test')
  const events: SessionEvent[] = ['First reply', 'Second reply'].map((text, index) => ({
    type: 'assistant/message',
    seq: SessionSeq(index),
    surfaceOp: 'append',
    time: 1,
    data: {
      turn: index + 1, step: 1, stream: [],
      message: createAssistantMessage({ source: { provider: 'test', model: 'test' }, content: [{ type: 'text', text }] }),
    },
  }))
  const event = events[0]
  assert.equal(event?.type, 'assistant/message')
  const messageId = event.data.message.id
  for (const plugin of [...sessionLayer(), (await import('@deepseek-ai/dsh-session-projection')).default]) {
    await ctx.plugin(plugin)
  }
  await ctx.plugin(FeedbackService, { maxNoteBytes: 8192 })
  await ctx.plugin(CommandRuntime)
  await ctx.plugin(feedbackCommand)
  const session = createSession(id, events, undefined, undefined, ctx.get('sessionData'))
  let detach = ctx.sessions.enter(session)
  ctx.sessions.announce(session)
  ctx.on('session/flush', current => {
    assert.equal(current.id, id)
    events.splice(0, events.length, ...snapshotLiveSessionEvents(current))
  })
  const stored = await ctx.messageFeedback.put({ sessionId: id, messageId, rating: 'positive', ifVersion: null })
  assert(stored.ok)
  const agent = {
    id, status: 'idle', session,
    ctx: { on: () => () => undefined },
    followup() {}, steer() {}, inbox: { remove: () => true },
  }
  const channel = createChannel(ctx, agent as never, { provider: 'test', model: 'test', cwd: process.cwd(), activity: false })
  const terminal = new Terminal({ cols: columns, rows: 36, allowProposedApi: true })
  class Output extends Writable {
    columns = columns
    rows = 36
    isTTY = true
    _write(chunk: unknown, _encoding: BufferEncoding, done: () => void): void { terminal.write(String(chunk), done) }
  }
  class Input extends PassThrough {
    isTTY = true
    setRawMode() { return this }
    ref() { return this }
    unref() { return this }
  }
  const stdin = new Input()
  const view = () => viewportLines(terminal, 36).join('\n')
  const waitFor = async (label: string) => assert(await settled(() => view().includes(label)), view())
  const records = () => snapshotLiveSessionEvents(session).filter(event => event.type === 'feedback/record')
  const openForm = async () => {
    stdin.write('\x1b[200~/feedback\x1b[201~\r')
    await waitFor('Session feedback')
    await waitFor('No category')
  }
  const jsx = <Chat channel={channel} questionStore={new QuestionStore()} approvalStore={new PermissionStore()}
    fullscreen={fullscreen} launchpadOnBoot={false} onExit={() => undefined} />
  const app = await render(fullscreen ? <AlternateScreen>{jsx}</AlternateScreen> : jsx, {
    stdout: new Output() as never, stdin: stdin as never, stderr: new Output() as never,
    patchConsole: false, exitOnCtrlC: false,
  })
  try {
    await waitFor('Second reply')
    await openForm()
    if (columns === 100) {
      const lines = view().split('\n')
      const start = lines.findIndex(line => line.includes('Session feedback'))
      console.log(lines.slice(start, start + 10).map(line => line.trimEnd()).join('\n'))
    }
    stdin.write('\r')
    await waitFor('Feedback note (optional)')
    await waitFor('Sending feedback may share session logs')
    stdin.write('discard me\x1b')
    assert(await settled(() => !view().includes('Feedback note (optional)')), view())
    assert.equal(records().length, 0)
    await openForm()
    stdin.write('\x1b[B\x1b[B\x1b[B\r')
    await waitFor('Feedback note (optional)')
    detach()
    stdin.write('\x1b[200~  中文反馈\r\nsecond line\x1b[201~')
    stdin.write('\n')
    stdin.write('third line  ')
    await waitFor('中文反馈↵second line↵third line')
    stdin.write('\r')
    await waitFor('session-not-found')
    await waitFor('中文反馈↵second line↵third line')
    assert.equal(records().length, 0)
    detach = ctx.sessions.enter(session)
    ctx.sessions.announce(session)
    stdin.write('\r\r')
    await waitFor('Feedback recorded')
    assert.deepEqual(records().map(event => event.data), [{ category: 'product-interaction', text: '中文反馈\nsecond line\nthird line' }])
    await openForm()
    stdin.write('\r')
    await waitFor('Feedback note (optional)')
    stdin.write('\r')
    assert(await settled(() => records().length === 2))
    assert.deepEqual(records()[1]?.data, {})
    stdin.write('\x1b[200~/feedback direct text\x1b[201~\r')
    assert(await settled(() => records().length === 3), view())
    assert.deepEqual(records()[2]?.data, { text: 'direct text' })
    const history = snapshotLiveSessionEvents(session)
    assert.equal(history.filter(event => event.type === 'command/run').length, 1)
    assert.equal(history.filter(event => event.type === 'turn/start').length, 0)
    const opened = channel.sessionFeedbackTarget()
    assert(opened)
    const grants = join(DATA_DIR, EXTENSION_GRANTS_FILE)
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(grants, JSON.stringify({
      denies: { root: [{ name: 'commands.invoke', scope: 'dsh-tui.feedback' }] },
    }), { flag: 'wx' })
    try {
      await assert.rejects(opened({ text: 'revoked while open' }), /denied by the grants file/i)
    } finally {
      unlinkSync(grants)
    }
    const scope = createScope(ctx, agent)
    await scope.ctx.plugin({
      inject: ['commands'],
      apply(scoped: Context) {
        scoped.commands.register({ name: 'feedback', description: 'Scoped feedback', handler: () => ({ kind: 'success', text: 'Scoped reply' }) })
      },
    })
    assert.equal(channel.sessionFeedbackTarget(), undefined)
    await assert.rejects(opened({ text: 'wrong command' }), /changed/i)
    assert.equal(await channel.runExternalCommand('feedback', ''), 'Scoped reply')
    await scope.dispose()
    assert.equal(records().length, 3)
    console.log(`PASS ${columns} columns: session feedback cancellation, retry, double Enter, empty entry, direct text and scoped command`)
    stdin.write('\x1b[1;2A')
    await waitFor('esc to return to input')
    // All rows in this fixture are selectable, including the command receipt.
    stdin.write('\x1b[A'.repeat(channel.rows.length - 1))
    stdin.write('f')
    await waitFor('Current rating: Good response')
    stdin.write('\x1b[B\r')
    await waitFor('Choose a feedback category')
    stdin.write('\x1b[B\x1b[B\x1b[B\r')
    await waitFor('Feedback note (optional)')
    stdin.write('\x1b[200~note from the TUI\x1b[201~\r')
    await waitFor('Current rating: Bad response')
    const updated = await ctx.messageFeedback.list({ sessionId: id })
    assert(updated.ok)
    assert.equal(updated.value.items.length, 1)
    assert.equal(updated.value.items[0]?.messageId, messageId)
    assert.equal(updated.value.items[0]?.category, 'product-interaction')
    assert.equal(updated.value.items[0]?.note, 'note from the TUI')
    await waitFor(columns === 100 ? 'note from the TUI' : 'Product features and interaction')
    if (columns === 100) {
      console.log(view().split('\n')
        .filter(line => /rating|feedback|Good response|Bad response|note from the TUI/u.test(line))
        .map(line => line.trimEnd()).join('\n'))
    }
    stdin.write('\x1b[A\r')
    assert(await settled(() => events.at(-1)?.type === 'feedback/message-delete'))
    const deleted = await ctx.messageFeedback.list({ sessionId: id })
    assert(deleted.ok && deleted.value.items.length === 0)
    const removal = events.at(-1)
    assert.equal(removal?.type, 'feedback/message-delete')
    assert.equal(removal.data.messageId, messageId)
    const row = channel.rows.find(candidate => candidate.kind === 'assistant' && candidate.text === 'First reply')
    assert(row)
    const stale = channel.messageFeedbackTarget(row)
    assert(stale)
    assert.equal(await stale.load(), null)
    const concurrent = await ctx.messageFeedback.put({ sessionId: id, messageId, rating: 'positive', ifVersion: null })
    assert(concurrent.ok)
    await assert.rejects(stale.save({ rating: 'negative' }), /changed in another surface/u)
    const final = await ctx.messageFeedback.list({ sessionId: id })
    assert(final.ok)
    assert.equal(final.value.items[0]?.version, concurrent.value.version)
    const expired = channel.sessionFeedbackTarget()
    assert(expired)
    channel.releaseContributions()
    await assert.rejects(expired({ text: 'expired binding' }), /session changed/i)
    assert.equal(records().length, 3)
    console.log(`PASS ${columns} columns ${fullscreen ? 'fullscreen' : 'inline'}: selected older reply, read, updated, removed, rejected a stale write`)
  } finally {
    app.unmount()
    channel.releaseContributions()
    detach()
    await ctx.fiber.dispose()
    terminal.dispose()
  }
}

await run(100, false)
await run(56, true)
