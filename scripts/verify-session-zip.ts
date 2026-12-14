/** Run with node --import tsx/esm scripts/verify-session-zip.ts */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { exportSessionZip } from '../src/dsh-adapter/session-zip.js'

const cwd = await mkdtemp(join(tmpdir(), 'verify-session-zip-'))
const id = 'qa-root'
const target = join(cwd, 'dsh-session-qa-root.zip')
const calls: string[] = []
let current = true
let failChild = false
const services = {
  sessions: {
    get: (key: string) => ({ id: key }),
    flush: async (session: { id: string }) => { calls.push(`flush ${session.id}`) },
  },
  sessionPersistence: {
    async open(key: string, mode: string) {
      assert.equal(mode, 'read')
      calls.push(`open ${key}`)
      if (key === 'child' && failChild) throw new Error('read failure')
      return {
        header: { id: key, type: 'header', version: 4, cwd, createdAt: 1 },
        read: async () => ({ events: [] }),
        close: async () => { calls.push(`close ${key}`) },
      }
    },
  },
  sessionQuery: {
    traceSession: async () => ({ descendants: [{ session: { header: { id: 'child', origin: 'subagent' } }, descendants: [] }] }),
  },
  attachments: {},
}
const ctx = { get: (name: keyof typeof services) => services[name] }
const controller = new AbortController()
const save = () => exportSessionZip(ctx as never, id as never, cwd, controller.signal, () => current)
try {
  const result = await save()
  assert.equal(result, target)
  const data = await readFile(target)
  assert.equal(data.readUInt32LE(), 0x04034b50)
  assert.ok(data.includes(Buffer.from('subagents/child/session.v4.jsonl')))
  assert.deepEqual(calls, ['flush qa-root', 'open qa-root', 'close qa-root', 'flush child', 'open child', 'close child'])
  if (process.platform !== 'win32') assert.equal((await stat(target)).mode & 0o777, 0o600)
  await writeFile(target, 'keep')
  const again = await save()
  assert.ok(again && again !== target)
  assert.equal(await readFile(target, 'utf8'), 'keep')
  const before = await readdir(cwd)
  failChild = true
  await assert.rejects(save())
  assert.deepEqual(await readdir(cwd), before)
  failChild = false
  current = false
  assert.equal(await save(), null)
  current = true
  assert.equal(await exportSessionZip({ get: () => undefined } as never, id as never, cwd, controller.signal, () => true), undefined)
  controller.abort()
  await assert.rejects(save())
  assert.deepEqual(await readdir(cwd), before)
  console.log('verify-session-zip: all checks passed')
} finally {
  await rm(cwd, { recursive: true, force: true })
}
