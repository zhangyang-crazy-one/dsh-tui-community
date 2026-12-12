/** Run after compile: node scripts/verify-schedule-connection.mjs */
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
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

function startHost() {
  let close
  apply({
    schedule,
    get: name => name === 'connection' ? connection : { onReady(listener) { listener(); return () => {} } },
    effect: register => { close = register() },
    logger: { warn: assert.fail },
  }, { socketPath })
  return close
}

const ctx = new Context()
ctx.baseUrl = import.meta.url
const originalSocket = process.env.DSH_TUI_SCHEDULE_SOCKET
let close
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
  assert.deepEqual(await panel.view({ id: 'task' }), { method: 'schedule/view', args: { request: { id: 'task' } } })
  assert.deepEqual(await service.list(), { method: 'schedule/list', args: { request: {} } })
  console.log('PASS: Desktop schedule tools, manual routes, caller, error codes, cancellation and reconnect')
} finally {
  close?.()
  if (originalSocket === undefined) delete process.env.DSH_TUI_SCHEDULE_SOCKET
  else process.env.DSH_TUI_SCHEDULE_SOCKET = originalSocket
  await rm(directory, { recursive: true, force: true })
}
