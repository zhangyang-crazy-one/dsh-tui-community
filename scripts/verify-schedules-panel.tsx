/** Run with `node --import tsx/esm scripts/verify-schedules-panel.tsx`. */
import assert from 'node:assert/strict'
import { PassThrough, Writable } from 'node:stream'
import React from 'react'
import xterm from '@xterm/headless'
import { SchedulesPanel } from '../src/components/SchedulesPanel.js'
import { isUnavailableLocalCommand, supportedLocalCommandNames } from '../src/commands.js'
import type { ScheduleDirectory } from '../src/dsh-adapter/schedule-scene.js'
import { setLang } from '../src/i18n.js'
import { AlternateScreen, render } from '../src/ui.js'
import { screenHas, settled, viewportLines } from './lib/term-test.mjs'

setLang('en')
const nonDshCommands = supportedLocalCommandNames({ dsh: false, has: () => true })
assert.ok(isUnavailableLocalCommand('schedules', { commands: nonDshCommands }))
type Task = Awaited<ReturnType<ScheduleDirectory['catalog']>>[number]
type Edit = Parameters<ScheduleDirectory['edit']>[0]
type Create = Parameters<ScheduleDirectory['create']>[0]
const id = 'schedule-fixture' as Task['id']
const initial: Task = {
  id,
  kind: 'rrule',
  title: 'Fixture reminder',
  prompt: 'Initial instruction',
  scheduledAt: '2099-12-11T15:50:00.000Z',
  rrule: 'DTSTART;TZID=Asia/Shanghai:20991211T235000\nRRULE:FREQ=DAILY;COUNT=1',
  status: 'active',
  target: { kind: 'new', create: {} },
  involvedSessionIds: [],
  updatedAt: '2099-12-11T15:04:00.000Z',
}
let stored: Task | undefined = initial
const attempts: Edit[] = []
const created: Create[] = []
let runs = 0
const service: ScheduleDirectory = {
  catalog: async () => stored === undefined ? [] : [stored],
  view: async () => stored ?? { id, code: 'schedule_not_found' },
  history: async () => ({ id, records: [], earlierRecordsUnavailable: false, earlierRecordsPruned: false, retention: { days: 30, records: 100 } }),
  edit: async change => {
    attempts.push(change)
    if (stored === undefined) return { id, code: 'schedule_not_found' }
    if (change.expectedUpdatedAt !== stored.updatedAt) return { id, code: 'schedule_conflict' }
    if (change.action === 'delete') {
      stored = undefined
      return { id, deleted: true }
    }
    const target = change.patch.target
    stored = {
      ...stored, prompt: change.patch.prompt ?? stored.prompt,
      ...(target?.kind === 'session' ? { target } : {}),
    }
    return stored
  },
  create: async task => {
    created.push(task)
    stored = { ...initial, title: task.title, prompt: task.prompt }
    return stored
  },
  run: async () => {
    runs++
    return runs === 1 ? stored! : { id, code: 'schedule_execution_pending' }
  },
}

const terminal = new xterm.Terminal({ cols: 80, rows: 26, allowProposedApi: true })
const stdout = Object.assign(new Writable({ write(chunk, _encoding, done) { terminal.write(String(chunk), done) } }), {
  isTTY: true, columns: 80, rows: 26,
})
const stdin = Object.assign(new PassThrough(), {
  isTTY: true,
  setRawMode() { return this },
  ref() { return this },
  unref() { return this },
})
const app = await render(
  <AlternateScreen><SchedulesPanel service={service} close={() => {}} openSession={async () => ({ ok: true })} /></AlternateScreen>,
  { stdout: stdout as unknown as NodeJS.WriteStream, stdin: stdin as unknown as NodeJS.ReadStream, patchConsole: false, exitOnCtrlC: false },
)
const see = async (text: string): Promise<void> => {
  assert.ok(await settled(() => screenHas(terminal, text)), `${text}\n${viewportLines(terminal).join('\n')}`)
}
const nextField = async (label: string): Promise<void> => {
  stdin.write('\t')
  assert.ok(await settled(() => {
    const lines = viewportLines(terminal)
    const index = lines.findIndex(line => line.trimStart().startsWith(label))
    return index >= 0 && lines[index + 1]?.trim() === '▏'
  }), `Expected focus on ${label}\n${viewportLines(terminal).join('\n')}`)
}
const key = (value: string) => stdin.write(value)

try {
  await see('Fixture reminder')
  console.log(viewportLines(terminal).filter(line => line.trim()).join('\n'))
  key('\r')
  await see('Initial instruction')
  key('i')
  await see('Ctrl+U Clear')
  stored = { ...initial, title: 'Edited in Web', updatedAt: '2099-12-11T15:05:00.000Z' }
  key('\x15')
  assert.ok(await settled(() => !screenHas(terminal, 'Initial instruction')))
  key('stale draft')
  await see('stale draft')
  key('\r')
  await see('This task changed elsewhere')
  assert.equal(attempts[0]?.expectedUpdatedAt, initial.updatedAt)
  assert.equal(stored.prompt, initial.prompt)
  key('r')
  await see('Edited in Web')
  key('h')
  await see('No recorded deliveries.')
  key('\x1b')
  await see('Schedule rule')
  key('d')
  await see('Permanently delete')
  key('\x1b')
  await see('Schedule rule')
  assert.equal(attempts.length, 1)
  key('d')
  await see('Permanently delete')
  key('\r')
  await see('No matching tasks.')
  assert.equal(attempts[1]?.action, 'delete')
  assert.equal(attempts[1]?.expectedUpdatedAt, '2099-12-11T15:05:00.000Z')
  key('n')
  await see('Tab Next field')
  console.log(viewportLines(terminal).filter(line => line.trim()).join('\n'))
  key('Manual reminder')
  await see('Manual reminder')
  await nextField('Task instruction')
  key('New instruction')
  await see('New instruction')
  await nextField('Run time')
  key('2099-12-12T11:12:00+08:00')
  await see('2099-12-12T11:12:00+08:00')
  await nextField('Destination')
  key('new')
  await see('new▏')
  await nextField('New session directory')
  key('/tmp/work')
  await see('/tmp/work')
  key('\r')
  await see('Schedule rule')
  assert.deepEqual(created, [{
    title: 'Manual reminder', prompt: 'New instruction', timing: { kind: 'at', at: '2099-12-12T11:12:00+08:00' },
    target: { kind: 'new', create: { cwd: '/tmp/work' } },
  }])
  key('x')
  await see('Deliver this task')
  key('\x1b')
  await see('Schedule rule')
  assert.equal(runs, 0)
  key('x')
  await see('Deliver this task')
  key('\r')
  await see('Delivered to the destination')
  key('x')
  await see('Deliver this task')
  key('\r')
  await see('delivery interval')
  assert.equal(runs, 2)
  key('\x1b')
  await see('Schedule rule')
  key('b')
  await see('new▏')
  key('\r')
  await see('Schedule rule')
  assert.equal(attempts.length, 2, 'saving an unchanged target must not reserve a new session')
  key('b')
  await see('new▏')
  key('\x15')
  assert.ok(await settled(() => !screenHas(terminal, 'new▏')))
  key('session-fixture')
  await see('session-fixture▏')
  console.log(viewportLines(terminal).filter(line => line.trim()).join('\n'))
  key('\r')
  await see('Target session session-fixture')
  assert.deepEqual(attempts[2], {
    id, action: 'update', expectedUpdatedAt: initial.updatedAt,
    patch: { target: { kind: 'session', sessionId: 'session-fixture' } },
  })
  key('b')
  await see('session-fixture▏')
  key('\x15')
  assert.ok(await settled(() => !screenHas(terminal, 'session-fixture▏')))
  await nextField('New session directory')
  key('/tmp/next')
  await see('/tmp/next▏')
  stored = { ...initial, updatedAt: '2099-12-11T15:07:00.000Z' }
  key('\r')
  await see('This task changed elsewhere')
  assert.deepEqual(attempts[3], {
    id, action: 'update', expectedUpdatedAt: initial.updatedAt,
    patch: { target: { kind: 'new_once', create: { cwd: '/tmp/next' } } },
  })
} finally {
  await app.unmount()
  terminal.dispose()
}

console.log('PASS: 80-column schedule catalog, stale edit, history, confirmed deletion, manual creation and Run now')
