// Run: node --import tsx/esm scripts/verify-plugin-market.ts
import assert from 'node:assert/strict'
import type { Context } from '@deepseek-ai/cordis'
import { createPluginInstallFlow } from '../src/dsh-adapter/plugin-install.js'
import { pluginMarketTarget, pluginMarketLines } from '../src/dsh-adapter/plugin-market.js'
import type { PluginManagerView } from '../src/dsh-adapter/plugin-manager.js'
import { t } from '../src/i18n.js'

const main = 'https://index.example/main.json'
const extra = 'https://index.example/extra.json'
const name = '@test/queue'
const registry = 'https://registry.example/'
const entry = {
  name,
  title: { en: 'Queue helper' },
  defaultVersion: '2.0.0',
  installation: { status: 'not-installed' },
  versions: ['2.0.0', '1.0.0'].map(version => ({
    version,
    compatibility: { compatible: true },
    install: { spec: `${name}@${version}`, registry },
  })),
}
let urls: string[] = []
let receivedQuery: unknown
const market = {
  listIndexes: () => urls.map(url => ({ url })),
  async setIndexes(next: string[]) {
    await new Promise(resolve => setImmediate(resolve))
    urls = next
  },
  async search(url: string, query: unknown) {
    assert.equal(url, main)
    receivedQuery = query
    return {
      entries: [entry], title: 'Test index', total: 21, nextOffset: 20, fetchedAt: 123,
      metadata: { categories: { tools: {} }, labels: {}, sortKeys: {} },
    }
  },
  async entry(url: string, packageName: string) {
    assert.equal(url, main)
    return packageName === name ? entry : undefined
  },
  async readEntryDetail(url: string, packageName: string, version: string) {
    assert.deepEqual([url, packageName, version], [main, name, '1.0.0'])
    return { status: 'found', markdown: 'readme for pinned version' }
  },
}
const ctx = {
  get(key: string, required: boolean) {
    assert.deepEqual([key, required], ['pluginMarket', false])
    return market
  },
} as unknown as Context

await Promise.all([pluginMarketLines(ctx, `market add ${main}`), pluginMarketLines(ctx, `market add ${extra}`)])
assert.deepEqual(urls, [main, extra], 'simultaneous writes retain both index URLs')
assert.ok((await pluginMarketLines(ctx, 'market')).some(line => line.includes(extra)))

const results = await pluginMarketLines(ctx, `market search ${main} job queue --category tools --label one --label two --sort downloads --order asc --offset 10 --refresh`)
assert.deepEqual(receivedQuery, {
  text: 'job queue', category: 'tools', labels: ['one', 'two'], sort: { kind: 'key', id: 'downloads', direction: 'asc' },
  offset: 10, limit: 20, refresh: true, fetchedAt: undefined,
})
assert.ok(results.some(line => line.includes('Queue helper')))
assert.ok(results.some(line => line.includes('--offset 20 --fetched-at 123')))
await pluginMarketLines(ctx, `market search ${main} --offset 20 --fetched-at 123`)
assert.equal((receivedQuery as { fetchedAt: number }).fetchedAt, 123)
assert.ok((await pluginMarketLines(ctx, `market show ${main} ${name} 1.0.0`)).includes('readme for pinned version'))
assert.deepEqual(await pluginMarketTarget(ctx, `market install ${main} ${name}`), { name, version: '2.0.0', spec: `${name}@2.0.0`, registry })
assert.deepEqual(await pluginMarketTarget(ctx, `market install ${main} ${name} 1.0.0`), { name, version: '1.0.0', spec: `${name}@1.0.0`, registry })
await assert.rejects(pluginMarketTarget(ctx, `market install ${main} ${name} 9.9.9`))
await assert.rejects(pluginMarketTarget(ctx, `market install ${main} missing`))

const selected = await pluginMarketTarget(ctx, `market install ${main} ${name} 1.0.0`)
const { spec, registry: source, ...expected } = selected
let installed = false
const manager = {
  async inspect(target, options) {
    assert.equal(target, spec)
    assert.equal(options?.registry, registry)
    return { status: 'accepted', kind: 'registry', bundle: true, registry, ...expected }
  },
  async installBundle(target, options) {
    assert.equal(target, spec)
    assert.equal(options?.registry, registry)
    assert.equal(options?.enabled, false)
    assert.equal(options?.saveExact, true)
    assert.deepEqual(options?.expected, expected)
    installed = true
    return { application: 'applied', bundle: name }
  },
} satisfies Pick<PluginManagerView, 'inspect' | 'installBundle'>
const flow = createPluginInstallFlow({
  manager: manager as PluginManagerView, spec,
  registry: source, marketSelection: expected,
  feed: { kind: 'unavailable', reason: 'fixture' },
  noticeOf: () => ({ kind: 'unjudged' }),
  busy: () => false, binding: () => 0, onLines: () => {},
})
assert.equal((await flow.begin()).kind, 'confirm')
assert.equal(installed, false)
assert.equal((await flow.confirm()).kind, 'done')
assert.equal(installed, true)
flow.dispose()

const targetCommit = 'f'.repeat(40)
const gitSpec = `git+https://git.example/tools/queue.git#${targetCommit}`
const gitVersion = { ...entry.versions[0], install: { spec: gitSpec }, update: true }
const gitMarket = {
  ...market,
  async entry() {
    return { ...entry, installation: { status: 'update-available', installedVersion: '1.0.0' }, versions: [gitVersion] }
  },
}
let calls = 0
const messages: string[] = []
const gitManager = {
  async listBundles() { return [{ name, version: '1.0.0', update: 'git' }] },
  async updateBundle(packageName: string, version: string, options: { spec?: string }) {
    assert.deepEqual([packageName, version, options.spec], [name, '2.0.0', gitSpec])
    calls += 1
    return { from: '1.0.0', to: '2.0.0', step: 'install', result: { application: 'failed' }, restore: { application: 'applied' } }
  },
} as unknown as PluginManagerView
const gitContext = { get: (key: string) => key === 'pluginMarket' ? gitMarket : gitManager } as unknown as Context
const { spec: gitTarget, ...gitSelection } = await pluginMarketTarget(gitContext, `market update ${main} ${name} 2.0.0`)
assert.equal(gitTarget, gitSpec)
assert.deepEqual(gitSelection.update, { from: '1.0.0', kind: 'git' })
const gitUpdate = createPluginInstallFlow({
  manager: gitManager, spec: gitTarget, marketSelection: gitSelection,
  feed: { kind: 'unavailable', reason: 'fixture' },
  noticeOf: () => ({ kind: 'unjudged' }),
  binding: () => 0, busy: () => false, onLines: lines => messages.push(...lines),
})
const prompt = await gitUpdate.begin()
assert.equal(prompt.kind, 'confirm')
assert.equal(prompt.artifact.name, name)
assert.equal(prompt.artifact.version, '2.0.0')
assert.equal(prompt.market?.source, gitSpec)
assert.equal(prompt.market.from, '1.0.0')
assert.equal(calls, 0)
await gitUpdate.confirm()
assert.equal(calls, 1)
assert.ok(messages.includes(t('plugins-market-restored', { version: '1.0.0' })), JSON.stringify(messages))
gitUpdate.dispose()

gitVersion.update = false
await assert.rejects(pluginMarketTarget(gitContext, `market update ${main} ${name} 2.0.0`))

const absent = { get: () => undefined } as unknown as Context
assert.ok((await pluginMarketLines(absent, 'market'))[0].includes('/plugin enable'))
await pluginMarketLines(ctx, `market remove ${extra}`)
assert.deepEqual(urls, [main])
console.log('verify-plugin-market OK')
