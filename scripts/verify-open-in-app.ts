/**
 * Run: node --import tsx/esm scripts/verify-open-in-app.ts
 *
 * Exercise the TUI action through the shipped Host's HTTP and Connection
 * plugins. The display application is a local Linux launcher fixture.
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import * as connection from '@deepseek-ai/dsh-client-connection'
import * as openInApp from '@deepseek-ai/dsh-host-open-in-app'
import { OPEN_IN_APP_APPS_PATH } from '@deepseek-ai/dsh-host-open-in-app/shared'
import { WebServer } from '@deepseek-ai/dsh-host-webserver'
import type { ChannelUi } from '../src/adapter/ports/channel-ui.js'
import type { DshChannelBinding } from '../src/dsh-adapter/channel/binding.js'
import { createOpenInAppAction } from '../src/dsh-adapter/channel/open-in-app.js'
import { createChannelOwner } from '../src/dsh-adapter/channel/owner.js'
import { setLang, t } from '../src/i18n.js'

if (process.platform !== 'linux') {
  console.log('open-in-app: Linux launcher fixture skipped on this platform')
  process.exit(0)
}

setLang('en')
const root = new Context()
const owner = createChannelOwner()
const fixture = await mkdtemp(join(tmpdir(), 'dsh-open-in-'))
const workspace = join(fixture, "session's workspace")
const launched = join(workspace, 'launched')
const launcher = join(fixture, 'code')
await mkdir(workspace)
await writeFile(launcher, '#!/bin/sh\nprintf "%s" "$1" > "$1/launched"\n', { mode: 0o700 })

root.provide('credentials', {
  modifyRecord: (_key: unknown, update: (previous: undefined) => Promise<unknown>) => update(undefined),
} as never)
root.provide('subprocess', {
  resolveExecutable: async (name: string) => name === 'code' ? launcher : null,
} as never)

let directory = workspace
let generation = 0
const binding: Pick<DshChannelBinding, 'capture' | 'isCurrent'> = {
  capture: () => ({ agent: { session: { header: { cwd: directory } } }, generation }) as ReturnType<DshChannelBinding['capture']>,
  isCurrent: captured => captured.generation === generation,
}
const notices: string[] = []
const action = createOpenInAppAction(root, {
  binding,
  owner,
  notify: message => { notices.push(message); return () => undefined },
})

const serverFiber = root.plugin(WebServer, { host: '127.0.0.1', port: 0 })
try {
  await serverFiber
  const connectionFiber = root.plugin(connection)
  try {
    await connectionFiber
    // Use the official provider shipped with the Web app on split-auth hosts.
    if (typeof Reflect.get(root.get('connection')!, 'authenticatedUrl') !== 'function') {
      const removeEntry = root.on('webserver/entry-url', (_base, entries) => {
        entries.push({ label: 'other server', url: 'http://127.0.0.1:1/connect', open: true })
      })
      await action.openInApp(async () => { throw new Error('no trusted entry') })
      assert.equal(notices.pop(), t('open-in-unavailable'))
      removeEntry()
      const web = createRequire(import.meta.resolve('@deepseek-ai/dsh-web-app'))
      const token = await import(pathToFileURL(web.resolve('@deepseek-ai/dsh-host-authentication-token')).href)
      await root.plugin(token)
    }
    const hostFiber = root.plugin(openInApp, { probeTimeoutMs: 2000, iconTimeoutMs: 2000, launchWatchMs: 1000 })
    try {
      await hostFiber
      const unauthenticated = await fetch(new URL(OPEN_IN_APP_APPS_PATH, root.webServer.getOrigin()))
      assert.equal(unauthenticated.status, 401)
      await unauthenticated.text()
      const choose: Parameters<ChannelUi['openInApp']>[0] = async (title, options) => {
        assert.equal(title, `Open ${workspace} in an application`)
        assert.ok(options.some(option => option.id === 'vscode' && option.label === 'VS Code'))
        return 'vscode'
      }
      await action.openInApp(choose)
      assert.equal(notices.at(-1), t('open-in-opened', { app: 'VS Code' }))
      assert.equal(await readFile(launched, 'utf8'), workspace)
      await rm(launched)

      const noticeCount = notices.length
      await action.openInApp(async () => { generation++; return 'vscode' })
      assert.equal(notices.length, noticeCount)
      await assert.rejects(readFile(launched), { code: 'ENOENT' })

      await action.openInApp(async (_title, _options, signal) => {
        action.cancel()
        assert.equal(signal.aborted, true)
        return undefined
      })
      assert.equal(notices.length, noticeCount)
      await assert.rejects(readFile(launched), { code: 'ENOENT' })

      directory = join(fixture, 'removed-session-directory')
      await action.openInApp(async () => 'vscode')
      assert.equal(notices.at(-1), t('open-in-missing-directory', { directory }))
    } finally {
      await hostFiber.dispose()
    }
  } finally {
    await connectionFiber.dispose()
  }
} finally {
  owner.dispose()
  await serverFiber.dispose()
  await root.fiber.dispose()
  await rm(fixture, { recursive: true, force: true })
}
console.log('open-in-app: authenticated catalog, exact launch path, session change, cancellation, missing directory passed')
