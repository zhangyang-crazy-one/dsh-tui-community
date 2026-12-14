/** Exercise the packaged browser entry with a local, session-scoped Desktop fixture. */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { chmod, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'

if (process.platform === 'win32') {
  console.log('verify-browser-handoff: requires a Unix socket')
  process.exit(0)
}

const directory = await mkdtemp(join(tmpdir(), 'dsh-browser-'))
const socket = join(directory, 'control.sock')
const requests = []
const server = createServer(client => {
  client.setTimeout(5000, () => client.destroy())
  createInterface({ input: client }).once('line', line => {
    const request = JSON.parse(line)
    requests.push(request)
    const tabs = request.sessionId === 'active'
      ? [{ tabId: 'tab3', title: '\x1b[31mExample\x1b[0m\npage', url: 'https://example.org/', visible: false }]
      : []
    client.end(`${JSON.stringify({ tabs })}\n`)
  })
})
const run = promisify(execFile)
const browser = (...args) => run(process.execPath, ['bin/dsh-tui.js', 'browser', ...args], {
  timeout: 5000, env: { ...process.env, DSH_DESKTOP_BROWSER_SOCKET: socket },
})
try {
  server.listen(socket)
  await once(server, 'listening')
  assert.match((await browser('--help')).stdout, /--sixel/)
  assert.equal((await browser('--session', 'active')).stdout, 'tab3  Example page  https://example.org/  (hidden)\n')
  assert.match((await browser('--session', 'other', '--socket', socket)).stdout, /no live Desktop Browser tabs/)
  await assert.rejects(browser('--session', 'active', '--tab', 'tab3'), /interactive terminal/)
  await chmod(directory, 0o755)
  await assert.rejects(browser('--session', 'active'), /owner-only/)
  assert.deepEqual(requests, [{ op: 'list', sessionId: 'active' }, { op: 'list', sessionId: 'other' }])
  console.log('verify-browser-handoff: entry, session scoping, title sanitization, TTY and socket permissions passed')
} finally {
  await new Promise(resolve => server.close(resolve))
  await rm(directory, { recursive: true, force: true })
}
