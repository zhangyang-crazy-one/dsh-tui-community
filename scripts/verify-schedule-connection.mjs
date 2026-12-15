/** Run after compile: node scripts/verify-schedule-connection.mjs */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstat, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Context } from '@deepseek-ai/cordis'
import { ScheduleInputError } from '@deepseek-ai/dsh-schedule'
import { desktopScheduleClient, provideDesktopSchedules } from '../lib/types/dsh-adapter/schedule-connection/client.js'
import { apply } from '../lib/types/dsh-adapter/schedule-connection/host.js'

if (process.platform === 'win32') {
  console.log('SKIP: the Desktop connection requires a Unix socket')
  process.exit(0)
}

const directory = await mkdtemp(join(tmpdir(), 'dsh-schedule-'))
const socketPath = join(directory, 'host.sock')
const actor = 'session-from-tui'
const task = { title: 'Meeting', prompt: 'Prepare notes', timing: { kind: 'rrule', rrule: 'invalid' } }
const entered = Promise.withResolvers()
const cancelled = Promise.withResolvers()
const schedule = {
  async create(request, actorSessionId, signal) {
    assert.equal(actorSessionId, actor)
    assert.deepEqual(request, task)
    signal.throwIfAborted()
    throw new ScheduleInputError('invalid_rule', 'Invalid recurrence')
  },
  async edit(request, actorSessionId, signal) {
    assert.equal(actorSessionId, actor)
    if (request.expectedUpdatedAt === 'stale') return { id: request.id, code: 'schedule_conflict' }
    entered.resolve()
    signal.addEventListener('abort', () => cancelled.resolve(), { once: true })
    await cancelled.promise
    signal.throwIfAborted()
  },
}
const connection = {
  createPeer: () => ({ async dispose() {} }),
  createSharedFetchHandler: () => ({
    async fetch(request) {
      const { method, payload: { args } } = await request.json()
      if (method === 'schedule/list' && args.request.limit === 0) {
        return Response.json({ result: { ok: false, error: {
          code: 'schedule/input-invalid', details: { code: 'invalid_rule' }, message: 'Invalid limit',
        } } })
      }
      const value = method === 'schedule/deliveryLimits' ? { newSessionIntervalSeconds: 600 } : { method, args }
      return Response.json({ result: { ok: true, value } })
    },
  }),
}

const events = new Context()
function startHost(warn = assert.fail) {
  let close
  apply({
    schedule,
    on: (event, listener) => events.on(event, listener),
    get: name => name === 'connection' ? connection : { onReady(listener) { listener(); return () => {} } },
    effect: register => { close = register() },
    logger: { warn },
  }, { socketPath })
  return close
}

const ctx = new Context()
ctx.baseUrl = import.meta.url
const originalSocket = process.env.DSH_TUI_SCHEDULE_SOCKET
let close
let unsubscribe
try {
  delete process.env.DSH_TUI_SCHEDULE_SOCKET
  await provideDesktopSchedules(ctx)
  assert.equal(ctx.get('schedule', false), undefined)
  process.env.DSH_TUI_SCHEDULE_SOCKET = socketPath
  close = startHost()
  await provideDesktopSchedules(ctx)
  const service = ctx.get('schedule')
  assert.deepEqual(service.deliveryLimits(), { newSessionIntervalSeconds: 600 })
  const list = { active: false, limit: 5, offset: 10 }
  assert.deepEqual(await service.list(list), { method: 'schedule/list', args: { request: list } })
  assert.deepEqual(await service.create(task), { method: 'schedule/create', args: { request: task } })
  const invalid = error => error instanceof ScheduleInputError && error.code === 'invalid_rule'
  await assert.rejects(service.list({ limit: 0 }), invalid)
  await assert.rejects(service.create(task, actor), invalid)
  const edit = { id: 'task', action: 'delete' }
  assert.deepEqual(await service.edit({ ...edit, expectedUpdatedAt: 'stale' }, actor),
    { id: edit.id, code: 'schedule_conflict' })
  const controller = new AbortController()
  const aborted = assert.rejects(service.edit(edit, actor, controller.signal), { name: 'AbortError' })
  await entered.promise
  controller.abort()
  await aborted
  await Promise.race([cancelled.promise, delay(2000, undefined, { ref: false }).then(() => assert.fail('Host did not cancel'))])
  close()
  await assert.rejects(service.list(), /Could not reach/)
  const local = new Context()
  local.provide('schedule', schedule)
  await provideDesktopSchedules(local)
  assert.equal(local.get('schedule').create, schedule.create)
  const panel = desktopScheduleClient(socketPath)
  close = startHost()
  assert.deepEqual(await panel.deleteInactive(), { method: 'schedule/deleteInactive', args: {} })
  let refreshes = 0
  const waitForUpdate = async count => {
    for (let i = 0; i < 100 && refreshes < count; i++) await delay(30)
    assert.equal(refreshes, count)
  }
  unsubscribe = panel.subscribe((connected = true) => { if (connected) refreshes++ })
  await waitForUpdate(1)
  events.emit('schedule/changed')
  await waitForUpdate(2)
  close()
  close = startHost()
  await waitForUpdate(3)
  unsubscribe()
  events.emit('schedule/changed')
  await delay(50)
  assert.equal(refreshes, 3)
  assert.deepEqual(await panel.view({ id: 'task' }), { method: 'schedule/view', args: { request: { id: 'task' } } })
  assert.deepEqual(await service.list(), { method: 'schedule/list', args: { request: {} } })
  const live = await lstat(socketPath)
  const occupied = Promise.withResolvers()
  const stopOther = startHost((_, reason) => occupied.resolve(reason))
  try {
    const reason = await Promise.race([occupied.promise, delay(2000, 'missing warning', { ref: false })])
    assert.match(reason, /EADDRINUSE/)
  } finally {
    stopOther()
  }
  assert.equal((await lstat(socketPath)).ino, live.ino)
  await panel.catalog()
  close()
  execFileSync(process.execPath, ['-e', `
    require('node:net').createServer().listen(process.argv[1], () => process.exit(0))
  `, socketPath])
  assert.ok((await lstat(socketPath)).isSocket())
  await assert.rejects(panel.catalog(), /Could not reach/)
  close = startHost()
  unsubscribe = panel.subscribe((connected = true) => { if (connected) refreshes++ })
  await waitForUpdate(4)
  assert.deepEqual(await panel.catalog(), { method: 'schedule/catalog', args: {} })
  assert.equal((await lstat(socketPath)).mode & 0o777, 0o600)
  console.log('PASS: Desktop schedule routes, caller, cancellation, change events, reconnect, active and stale sockets')
} finally {
  unsubscribe?.()
  close?.()
  if (originalSocket === undefined) delete process.env.DSH_TUI_SCHEDULE_SOCKET
  else process.env.DSH_TUI_SCHEDULE_SOCKET = originalSocket
  await rm(directory, { recursive: true, force: true })
}
