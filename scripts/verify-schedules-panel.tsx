/** Run with `node --import tsx/esm scripts/verify-schedules-panel.tsx`. */
import assert from 'node:assert/strict'
import { PassThrough, Writable } from 'node:stream'
import React from 'react'
import xterm from '@xterm/headless'
import { SchedulesPanel } from '../src/components/SchedulesPanel.js'
import { ScheduleDraftContext, recommendations } from '../src/components/scheduleDraft.js'
import { nextRun, timingInput, timingText } from '../src/components/scheduleFields.js'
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
const floor = '2099-12-11T15:55:00.000Z'
assert.equal(nextRun({ ...initial, deliveryFloorEndsAt: floor }), floor)
assert.equal(nextRun({ ...initial, status: 'ended', deliveryFloorEndsAt: floor }), initial.scheduledAt)
for (const [task, timing] of [
  [initial, { kind: 'rrule', rrule: initial.rrule }],
  [{ ...initial, kind: 'after', afterSeconds: 123 }, { kind: 'after', after_seconds: 123 }],
  [{ ...initial, kind: 'every', everySeconds: 127 }, { kind: 'every', every_seconds: 127 }],
  [{ ...initial, kind: 'daily', timeZone: 'UTC', time: '09:03:02.055' },
    { kind: 'daily', daily: { time_zone: 'UTC', time: '09:03:02.055' } }],
  [{ ...initial, kind: 'weekly', timeZone: 'UTC', time: '09:03:02.055', weekdays: [2, 4] },
    { kind: 'weekly', weekly: { time_zone: 'UTC', time: '09:03:02.055', weekdays: [2, 4] } }],
  [{ ...initial, kind: 'cron', timeZone: 'Asia/Shanghai', expression: '0 8 * * 1-5' },
    { kind: 'cron', cron: { time_zone: 'Asia/Shanghai', expression: '0 8 * * 1-5' } }],
] satisfies [Task, Create['timing']][]) {
  assert.deepEqual(timingInput(timingText(task)), timing)
}
let stored: Task | undefined = initial
const attempts: Edit[] = []
const created: Create[] = []
let runs = 0
let changed: (() => void) | undefined
let readCount = 0
let cleared = 0
const opened: string[] = []
const resumed: string[] = []
const prompts: string[] = []
let locked = false
const receipt = {
  deliveredAt: initial.scheduledAt, scheduledAt: initial.scheduledAt,
  targetSessionId: 'last-session' as NonNullable<Task['lastDelivery']>['targetSessionId'],
  messageId: 'message-1' as NonNullable<Task['lastDelivery']>['messageId'],
}
const service: ScheduleDirectory = {
  catalog: async () => {
    readCount++
    return stored === undefined ? [] : [stored]
  },
  deleteInactive: async () => {
    cleared++
    if (cleared === 1) throw new Error('Partial failure')
    stored = undefined
    return { deleted: 1 }
  },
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
  <AlternateScreen>
    <ScheduleDraftContext.Provider value={async prompt => { prompts.push(prompt); return true }}>
    <SchedulesPanel
      service={service}
      subscribe={listener => { changed = listener; return () => { changed = undefined } }}
      listWorkspaces={async () => [{ title: 'Sample project', path: '/tmp/project', present: true, sessionCount: 1, id: 'w' }]}
      close={() => {}}
      openSession={async target => {
        opened.push(target)
        if (locked) return { ok: false, reason: 'failed', code: 'owned-elsewhere', error: 'locked' }
        if (target === 'archived') return { ok: false, reason: 'unavailable' }
        resumed.push(target)
        return { ok: true }
      }}
      previewSession={async target => [{ role: 'assistant', text: `Preview for ${target}`, at: undefined }]}
    />
    </ScheduleDraftContext.Provider>
  </AlternateScreen>,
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
  stored = { ...initial, title: 'Web update' }
  changed?.()
  await see('Web update')
  key('/')
  await see('Finish search')
  key('instruction')
  await see('instruction▏')
  assert.ok(screenHas(terminal, 'Web update'))
  key('\x15')
  await see('Search ▏')
  key('\r')
  await see('Tab Filter')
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
  await see('stale draft')
  assert.equal(attempts[0]?.expectedUpdatedAt, initial.updatedAt)
  assert.equal(stored.prompt, initial.prompt)
  key('r')
  await see('Edited in Web')
  await see('stale draft▏')
  assert.equal(attempts.length, 1)
  key('\r')
  await see('Schedule rule')
  assert.equal(stored.prompt, 'stale draft')
  assert.deepEqual(attempts[1], {
    id, action: 'update', expectedUpdatedAt: stored.updatedAt, patch: { prompt: 'stale draft' },
  })
  key('h')
  await see('No recorded deliveries.')
  key('\x1b')
  await see('Schedule rule')
  key('d')
  await see('Permanently delete')
  key('\x1b')
  await see('Schedule rule')
  assert.equal(attempts.length, 2)
  key('d')
  await see('Permanently delete')
  key('\r')
  await see('No matching tasks.')
  await see('Daily brief')
  assert.equal(recommendations.length, 8)
  key('1')
  assert.ok(await settled(() => prompts[0]?.includes('weekday brief')))
  assert.equal(created.length, 0)
  assert.equal(attempts[2]?.action, 'delete')
  assert.equal(attempts[2]?.expectedUpdatedAt, '2099-12-11T15:05:00.000Z')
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
  assert.equal(attempts.length, 3, 'saving an unchanged target must not reserve a new session')
  key('b')
  await see('new▏')
  key('\x15')
  assert.ok(await settled(() => !screenHas(terminal, 'new▏')))
  key('session-fixture')
  await see('session-fixture▏')
  console.log(viewportLines(terminal).filter(line => line.trim()).join('\n'))
  key('\r')
  await see('Target session session-fixture')
  assert.deepEqual(attempts[3], {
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
  assert.deepEqual(attempts[4], {
    id, action: 'update', expectedUpdatedAt: initial.updatedAt,
    patch: { target: { kind: 'new_once', create: { cwd: '/tmp/next' } } },
  })
  await see('/tmp/next')
  key('\x1b')
  await see('Schedule rule')
  stored = { ...initial, kind: 'at', title: 'One shot', lastDelivery: receipt }
  changed?.()
  await see('One shot')
  key('e')
  await see(`${initial.scheduledAt}▏`)
  key('\x15')
  assert.ok(await settled(() => !screenHas(terminal, `${initial.scheduledAt}▏`)))
  key('2099-12-12T14:30:00Z')
  await see('14:30:00Z▏')
  key('\r')
  await see('Schedule rule')
  assert.deepEqual(attempts.at(-1), {
    id, action: 'update', expectedUpdatedAt: initial.updatedAt, patch: { timing: { kind: 'at', at: '2099-12-12T14:30:00Z' } },
  })
  key('s')
  assert.ok(await settled(() => resumed[0] === 'last-session'))
  const archived = { ...receipt, messageId: 'message-2' as typeof receipt.messageId, targetSessionId: 'archived' as typeof receipt.targetSessionId }
  const older = { ...receipt, messageId: 'message-3' as typeof receipt.messageId, prompt: 'Older instruction' }
  service.history = async ({ before }) => ({
    id, earlierRecordsUnavailable: false, earlierRecordsPruned: false, retention: { days: 30, records: 100 },
    records: before ? [archived, older] : [{ ...receipt, prompt: 'Current instruction' }, archived],
    ...(!before ? { nextBefore: archived.messageId } : {}),
  })
  key('h')
  await see('Current instruction')
  locked = true
  key('s')
  await see('Preview for last-session')
  key('\x1b')
  await see('Current instruction')
  locked = false
  key('\x1b[B')
  await see('archived')
  key('\r')
  await see('Could not open')
  assert.equal(opened.at(-1), 'archived')
  const readPage = service.history
  service.history = async () => ({ id, code: 'delivery_cursor_not_found' })
  key('n')
  await see('History changed')
  await see('archived')
  service.history = async () => { throw new Error('Offline history') }
  key('r')
  await see('Offline history')
  await see('archived')
  service.history = readPage
  key('n')
  await see('Older instruction')
  await see('3/3')
  key('\x1b[A')
  await see('archived')
  key('\x1b[B')
  await see('Older instruction')
  key('s')
  assert.ok(await settled(() => resumed.length === 2))
  const latest = { ...receipt, messageId: 'message-4' as typeof receipt.messageId, deliveredAt: '2099-12-11T15:51:12.000Z' }
  const newestPage = {
    id, earlierRecordsUnavailable: false, earlierRecordsPruned: true, retention: { days: 30, records: 100 },
    records: [{ ...latest, prompt: 'New delivery\n第二行\nHidden until expanded' }],
  }
  service.history = async () => newestPage
  stored = { ...stored, lastDelivery: latest }
  changed?.()
  await see('New delivery')
  console.log(viewportLines(terminal).filter(line => line.trim()).join('\n'))
  await see('1/1')
  await see(latest.scheduledAt)
  await see(latest.deliveredAt)
  await see('30 days')
  assert.ok(!screenHas(terminal, 'Hidden until expanded'))
  key(' ')
  await see('Hidden until expanded')
  key(' ')
  assert.ok(await settled(() => !screenHas(terminal, 'Hidden until expanded')))

  // A newer delivery can supersede a pending history read, even if the earlier read finishes last.
  const delayed = Promise.withResolvers<typeof newestPage>()
  let pending = false
  service.history = () => { pending = true; return delayed.promise }
  key('r')
  assert.ok(await settled(() => pending))
  const next = { ...receipt, messageId: 'message-5' as typeof receipt.messageId }
  service.history = async () => ({ ...newestPage, records: [{ ...next, prompt: 'Latest delivery' }] })
  stored = { ...stored, lastDelivery: next }
  changed?.()
  await see('Latest delivery')
  delayed.resolve(newestPage)
  key('s')
  assert.ok(await settled(() => resumed.length === 3))
  assert.ok(screenHas(terminal, 'Latest delivery'))
  key('\x1b')
  await see('Schedule rule')
  key('b')
  await see('new▏')
  await nextField('New session directory')
  key('\x17')
  await see('Sample project')
  key('\r')
  await see('/tmp/project▏')
  key('\x1b')
  await see('Schedule rule')
  key('\x1b')
  await see('Tab Filter')
  terminal.resize(54, 21)
  stdout.columns = 54
  stdout.rows = 21
  stdout.emit('resize')
  key('/')
  await see('Finish search')
  key('LAST-session')
  await see('LAST-session▏')
  assert.ok(screenHas(terminal, 'One shot'))
  key('\r')
  await see('Tab Filter')
  key('\t')
  await see('[Enabled]')
  stored = { ...stored, status: 'ended' }
  changed?.()
  await see('No matching tasks.')
  key('\x1b[Z')
  await see('One shot')
  key('c')
  await see('all ended tasks')
  console.log(viewportLines(terminal).filter(line => line.trim()).join('\n'))
  key('\x1b')
  await see('One shot')
  assert.equal(cleared, 0)
  key('c')
  await see('all ended tasks')
  const reads = readCount
  key('\r')
  await see('Partial failure')
  assert.ok(readCount > reads)
  key('c')
  await see('all ended tasks')
  key('\r')
  await see('Cleared 1')
  assert.equal(cleared, 2)
} finally {
  await app.unmount()
  terminal.dispose()
}
assert.equal(changed, undefined)

console.log('PASS: 80/54 columns, live catalog and deliveries, pagination, stale reads, conflicts, rules, templates, destinations, preview, run and cleanup')
