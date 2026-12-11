// Run: node --import tsx/esm scripts/verify-plugin-market.ts
import assert from 'node:assert/strict'
import type { Context } from '@deepseek-ai/cordis'
import { createPluginInstallFlow } from '../src/dsh-adapter/plugin-install.js'
import { pluginMarketInstallTarget, pluginMarketLines } from '../src/dsh-adapter/plugin-market.js'
import type { PluginManagerView } from '../src/dsh-adapter/plugin-manager.js'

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
assert.deepEqual(await pluginMarketInstallTarget(ctx, `market install ${main} ${name}`), { name, version: '2.0.0', spec: `${name}@2.0.0`, registry })
assert.deepEqual(await pluginMarketInstallTarget(ctx, `market install ${main} ${name} 1.0.0`), { name, version: '1.0.0', spec: `${name}@1.0.0`, registry })
await assert.rejects(pluginMarketInstallTarget(ctx, `market install ${main} ${name} 9.9.9`))
await assert.rejects(pluginMarketInstallTarget(ctx, `market install ${main} missing`))

const selected = await pluginMarketInstallTarget(ctx, `market install ${main} ${name} 1.0.0`)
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

const absent = { get: () => undefined } as unknown as Context
assert.ok((await pluginMarketLines(absent, 'market'))[0].includes('/plugin enable'))
await pluginMarketLines(ctx, `market remove ${extra}`)
assert.deepEqual(urls, [main])
console.log('verify-plugin-market OK')
