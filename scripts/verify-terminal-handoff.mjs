/** Exercise the Unix handoff socket, including its production CLI list entry. */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, stat } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { apply } from '../lib/types/dsh-adapter/terminal-handoff/host.js'
import { readMessages, writeMessage } from '../lib/types/dsh-adapter/terminal-handoff/wire.js'

if (process.platform === 'win32') {
  console.log('verify-terminal-handoff: Unix sockets required')
  process.exit(0)
}

const exec = promisify(execFile)
const dir = await mkdtemp(join(tmpdir(), 'terminal-handoff-'))
const socketPath = join(dir, 'dsh.sock')
const terminal = { id: 'terminal-a', title: 'Bash', cwd: '/workspace', state: 'running', exitCode: null }
let dispose
let attached
let peerDisposals = 0
const connection = {
  createPeer(options) {
    assert.deepEqual(options, { principal: { kind: 'owner' }, interactions: 'none' })
    return { async dispose() { peerDisposals += 1 } }
  },
  createSharedFetchHandler(channel) {
    assert.equal(channel, '/api')
    return {
      async fetch(request) {
        assert.equal(new URL(request.url).pathname, '/api/terminal/list')
        const rpc = await request.json()
        assert.deepEqual(rpc.payload, { args: { sessionId: 'session-a' } })
        return Response.json({ result: { ok: true, value: [terminal] } })
      },
    }
  },
}
const typertGateway = {
  wireStream: {
    async *open(endpoint, payload, commands, _peer, signal) {
      assert.equal(endpoint, 'terminal/attach')
      assert.deepEqual(payload, { args: { agentId: 'session-a', id: terminal.id } })
      attached = signal
      yield { type: 'snapshot', screen: 'original shell output', info: terminal, writable: true }
      for await (const command of commands) {
        assert.deepEqual(command, { type: 'write', sequence: 1, data: '你好\n', typed: true })
        yield { type: 'ack', sequence: 1 }
      }
    },
  },
}
const services = {
  connection,
  typertGateway,
  appReady: { onReady(listener) { listener(); return () => {} } },
}
const ctx = {
  get: name => services[name],
  effect(install) { dispose = install() },
  logger: { warn(...args) { console.error(...args) } },
}

async function waitFor(check) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await check()) return
    await delay(20)
  }
  throw new Error('Timed out waiting for the terminal handoff fixture.')
}

let client
try {
  await mkdir(join(dir, 'shared'), { mode: 0o755 })
  assert.throws(() => apply(ctx, { socketPath: join(dir, 'shared', 'dsh.sock') }), /owner-only/)
  apply(ctx, { socketPath })
  await waitFor(async () => ((await stat(socketPath).catch(() => undefined))?.mode & 0o777) === 0o600)
  const args = ['bin/dsh-tui.js', 'terminal', '--socket', socketPath, '--session', 'session-a']
  const { stdout } = await exec(process.execPath, args, { timeout: 5000 })
  assert.deepEqual(JSON.parse(stdout), [terminal])
  await waitFor(() => peerDisposals === 1)

  client = createConnection(socketPath)
  client.setTimeout(5_000, () => client.destroy(new Error('Timed out waiting for the handoff stream.')))
  await once(client, 'connect')
  await writeMessage(client, { type: 'attach', sessionId: 'session-a', terminalId: terminal.id })
  const frames = readMessages(client, 1024)
  const { value: snapshot } = await frames.next()
  assert.equal(snapshot.screen, 'original shell output')
  assert.equal(snapshot.info.id, terminal.id)
  await writeMessage(client, { type: 'write', sequence: 1, data: '你好\n', typed: true })
  assert.deepEqual((await frames.next()).value, { type: 'ack', sequence: 1 })
  client.destroy()
  await waitFor(() => attached.aborted && peerDisposals === 2)
  dispose()
  await waitFor(async () => !(await stat(socketPath).catch(() => false)))
  console.log('verify-terminal-handoff: private socket, session-scoped list, duplex attach and detach passed')
} finally {
  client?.destroy()
  dispose?.()
  await rm(dir, { recursive: true, force: true })
}
