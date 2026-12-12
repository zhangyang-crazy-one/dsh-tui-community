/** Run with node --import tsx/esm scripts/verify-cordis-plugins.ts */
import assert from 'node:assert/strict'
import { setLang } from '../src/i18n.js'
import { manageCordisPlugins } from '../src/dsh-adapter/cordis-plugins.js'
import { TuiDialogStore } from '../src/dsh-adapter/dialogs.js'

setLang('en')
const agent = { id: 'session-qa' }
const host = { packageId: 'pkg-1', name: 'Mint\x1b[32m', purpose: 'Local test', hasHostHalf: true, hasClientHalf: false }
const second = { ...host, packageId: 'pkg-2', name: 'Plum' }
const browser = { ...host, packageId: 'pkg-3', name: 'View', hasClientHalf: true }
const row = { pluginId: 'probe-1', agentId: agent.id, packages: [host, second, browser] }
const other = { ...row, agentId: 'session-other', pluginId: 'probe-2' }
const calls: string[] = []
const dialogs = new TuiDialogStore()
let rows: unknown[] = [other]
let current = true
const runner = {
  inventory: () => rows,
  async run(owner: unknown, plugin: string, pkg: string, mode: string) {
    assert.equal(owner, agent)
    calls.push(`${mode} ${plugin} ${pkg}`)
    return { ok: true, status: 'running', waitingFor: [] }
  },
  async stopFromPanel(owner: unknown, plugin: string) {
    assert.equal(owner, agent)
    calls.push(`stop ${plugin}`)
    return { ok: false, message: 'Host refused' }
  },
  async undefineFromPanel(owner: unknown, plugin: string) {
    assert.equal(owner, agent)
    calls.push(`remove ${plugin}`)
    return { ok: true, wasRunning: false }
  },
}
let service = runner
// Cordis wraps the same implementation in a new proxy on each service lookup.
const getRunner = () => new Proxy(service, {
  get: (target, key) => key === Symbol.for('cordis.original') ? target : Reflect.get(target, key),
})
const open = () => manageCordisPlugins(getRunner as never, agent as never, dialogs, () => current)
const answer = async (value: string | boolean | undefined) => {
  const dialog = dialogs.getSnapshot()!
  assert.ok(dialog)
  if (value === undefined) dialogs.cancel(dialog.key)
  else dialogs.decide(dialog.key, value)
  await Promise.resolve()
}
assert.match((await open()).join(' '), /No dynamic/)
assert.match((await manageCordisPlugins(() => undefined, agent as never, dialogs, () => true)).join(' '), /unavailable/)
rows = [row, other]
let pending = open()
const list = dialogs.getSnapshot()!
assert.equal(list.kind, 'select')
assert.equal(list.options.length, 3)
assert.ok(list.options[0].label.includes('Mint'))
assert.ok(!list.options[0].label.includes('\x1b'))
await answer(undefined)
assert.deepEqual(await pending, [])
pending = open()
await answer('pkg-1')
await answer('run')
assert.match((await pending).join(' '), /running/)
assert.deepEqual(calls, ['run probe-1 pkg-1'])
const active = { ...row, currentPackageId: 'pkg-1', activeRun: { pluginRunId: 'run-1', packageId: 'pkg-1' } }
rows = [active]
pending = open()
await answer('pkg-2')
await answer('run')
await pending
assert.equal(calls.at(-1), 'update probe-1 pkg-2')
pending = open()
await answer('pkg-3')
const actions = dialogs.getSnapshot()!
assert.equal(actions.kind, 'select')
assert.ok(!actions.options.some(option => option.id === 'run'))
await answer(undefined)
await pending
pending = open()
await answer('pkg-1')
await answer('stop')
assert.match((await pending).join(' '), /Host refused/)
assert.equal(calls.at(-1), 'stop probe-1')
pending = open()
await answer('pkg-1')
await answer('remove')
await answer(false)
await pending
assert.equal(calls.length, 3)
pending = open()
await answer('pkg-1')
await answer('remove')
rows = [row]
await answer(true)
assert.match((await pending).join(' '), /changed/)
assert.equal(calls.length, 3)
pending = open()
await answer('pkg-1')
current = false
await answer('run')
await pending
assert.equal(calls.length, 3)
current = true
pending = open()
await answer('pkg-1')
service = { ...runner }
await answer('run')
assert.match((await pending).join(' '), /changed/)
assert.equal(calls.length, 3)
pending = open()
await answer('pkg-1')
await answer('remove')
await answer(true)
assert.match((await pending).join(' '), /removed/)
assert.deepEqual(calls, ['run probe-1 pkg-1', 'update probe-1 pkg-2', 'stop probe-1', 'remove probe-1'])
console.log('verify-cordis-plugins: all checks passed')
