import { parseArgs } from 'node:util'
import type { Context } from '@deepseek-ai/cordis'
import { getLang, t } from '../i18n.js'
import { PLUGIN_MARKET_BUNDLE } from './experimental-bundles.js'
import { pluginManagerOf } from './plugin-manager.js'
import { cell } from './plugins-info.js'

// The optional host service owns index validation, fetching, filtering,
// version compatibility, and construction of the pinned install target.
interface MarketInstallTarget {
  readonly spec: string
  readonly registry?: string
}

interface MarketEntry {
  readonly name: string
  readonly title?: string | Readonly<Record<string, string>>
  readonly description?: string | Readonly<Record<string, string>>
  readonly defaultVersion?: string
  readonly installation: { readonly status: string; readonly installedVersion?: string }
  readonly versions: readonly {
    readonly version: string
    readonly install: MarketInstallTarget
    readonly compatibility: { readonly compatible: boolean; readonly exempted?: boolean }
    readonly update?: boolean
  }[]
}

type MarketSort =
  | { kind: 'index' | 'relevance' }
  | { kind: 'published'; direction: 'asc' | 'desc' }
  | { kind: 'key'; id: string; direction: 'asc' | 'desc' }

interface MarketService {
  listIndexes(): readonly { url: string; title?: MarketEntry['title']; error?: string }[]
  setIndexes(urls: string[]): Promise<void>
  search(url: string, query: {
    text?: string; category?: string; labels?: string[]; sort: MarketSort
    offset: number; limit: number; refresh?: boolean; fetchedAt?: number
  }): Promise<{
    title: MarketEntry['title']; entries: readonly MarketEntry[]; total: number; nextOffset: number | null; fetchedAt: number
    metadata: { categories: object; labels: object; sortKeys: object }
  }>
  entry(url: string, name: string): Promise<MarketEntry | undefined>
  readEntryDetail(url: string, name: string, version: string, locale: string): Promise<
    { status: 'found'; markdown: string } | { status: 'none' }
  >
}

const searchOptions = {
  category: { type: 'string' },
  label: { type: 'string', multiple: true },
  sort: { type: 'string' },
  order: { type: 'string' },
  offset: { type: 'string' },
  'fetched-at': { type: 'string' },
  refresh: { type: 'boolean' },
} as const

function marketOf(ctx: Context): MarketService {
  const market = ctx.get('pluginMarket', false) as MarketService | undefined
  if (!market) throw new Error(t('plugins-market-unavailable', { bundle: PLUGIN_MARKET_BUNDLE }))
  return market
}

function marketText(value: MarketEntry['title']): string {
  if (typeof value === 'string') return cell(value)
  return cell(value?.[getLang() === 'zh' ? 'zh-CN' : 'en'] ?? value?.[getLang()] ?? value?.en)
}

function usage(): string[] {
  return [
    '/plugin market',
    '/plugin market add|remove <index-url>',
    '/plugin market search <index-url> [query] [--category ID] [--label ID] [--sort index|relevance|published|ID] [--order asc|desc] [--offset N] [--fetched-at N] [--refresh]',
    '/plugin market show <index-url> <package> [version]',
    '/plugin market install <index-url> <package> [version]',
    '/plugin market update <index-url> <package> [version]',
  ]
}

const indexWrites = new WeakMap<MarketService, Promise<void>>()

function editIndexes(market: MarketService, action: 'add' | 'remove', url: string): Promise<void> {
  // Wait before reading so two TUI writes cannot both replace the same list.
  const previous = indexWrites.get(market) ?? Promise.resolve()
  const write = previous.catch(() => undefined).then(async () => {
    const urls = market.listIndexes().map(index => index.url)
    if (action === 'remove' && !urls.includes(url)) throw new Error(t('plugins-market-unknown-index', { url: cell(url) }))
    await market.setIndexes(action === 'add' ? [...urls, url] : urls.filter(candidate => candidate !== url))
  })
  indexWrites.set(market, write)
  return write
}

async function findEntry(market: MarketService, url: string, name: string): Promise<MarketEntry> {
  const entry = await market.entry(url, name)
  if (!entry) throw new Error(t('plugins-market-unknown-entry', { name: cell(name) }))
  return entry
}

function entryVersion(entry: MarketEntry, requested: string | undefined) {
  const version = requested ?? entry.defaultVersion
  const selected = entry.versions.find(candidate => candidate.version === version)
  if (!selected) throw new Error(t('plugins-market-unknown-version', { version: cell(version ?? '—') }))
  return selected
}

export async function pluginMarketTarget(
  ctx: Context, args: string,
): Promise<MarketInstallTarget & {
  readonly name: string
  readonly version: string
  readonly update?: { readonly from: string; readonly kind: 'git' | 'registry' }
}> {
  const [, action, url, name, version, ...extra] = args.trim().split(/\s+/u)
  if (!url || !name || extra.length > 0) throw new Error(usage()[action === 'update' ? 5 : 4])
  const entry = await findEntry(marketOf(ctx), url, name)
  const selected = entryVersion(entry, version)
  const target = { ...selected.install, name: entry.name, version: selected.version }
  if (action !== 'update') return target
  const manager = pluginManagerOf(ctx)
  if (!manager?.updateBundle) throw new Error(t('plugins-market-update-unavailable'))
  const installed = (await manager.listBundles()).find(bundle => bundle.name === entry.name)
  const kind = selected.install.spec.startsWith('git+') ? 'git' : 'registry'
  if (!installed?.version || installed.update !== kind || (kind === 'git' && !selected.update)) {
    throw new Error(t('plugins-market-update-ineligible', { name: cell(name), version: cell(selected.version) }))
  }
  return { ...target, update: { from: installed.version, kind } }
}

function entrySummary(entry: MarketEntry): string {
  const title = marketText(entry.title)
  const label = title && title !== entry.name ? `${title} (${cell(entry.name)})` : cell(entry.name)
  return `${label} · ${cell(entry.defaultVersion ?? '—')} · ${cell(entry.installation.status)}${entry.installation.installedVersion ? ` ${cell(entry.installation.installedVersion)}` : ''}`
}

async function search(market: MarketService, url: string, args: string[]): Promise<string[]> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: searchOptions })
  const offset = Number(values.offset ?? 0)
  const fetchedAt = values['fetched-at'] === undefined ? undefined : Number(values['fetched-at'])
  for (const [flag, value] of [['--offset', offset], ['--fetched-at', fetchedAt]] as const) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
      throw new Error(t('plugins-market-invalid-page-value', { flag }))
    }
  }
  const direction = values.order ?? 'desc'
  if (direction !== 'asc' && direction !== 'desc') throw new Error(t('plugins-market-invalid-order'))
  const key = values.sort ?? (positionals.length ? 'relevance' : 'index')
  const sort: MarketSort = key === 'index' || key === 'relevance' ? { kind: key }
    : key === 'published' ? { kind: key, direction } : { kind: 'key', id: key, direction }
  const result = await market.search(url, {
    text: positionals.join(' ') || undefined, category: values.category, labels: values.label,
    sort, offset, limit: 20, refresh: values.refresh, fetchedAt,
  })
  const lines = [t('plugins-market-results', { title: marketText(result.title), count: result.total }), ...result.entries.map(entrySummary)]
  for (const [option, entries] of [ ['--category', result.metadata.categories], ['--label', result.metadata.labels], ['--sort', result.metadata.sortKeys] ] as const) {
    const keys = Object.keys(entries).map(cell)
    if (keys.length) lines.push(`${option} · ${keys.join(', ')}`)
  }
  if (result.nextOffset !== null) lines.push(t('plugins-market-next', { offset: result.nextOffset, fetchedAt: result.fetchedAt }))
  return lines
}

async function describe(market: MarketService, url: string, name: string, version: string | undefined): Promise<string[]> {
  const entry = await findEntry(market, url, name)
  const lines = [entrySummary(entry), marketText(entry.description)].filter(Boolean)
  for (const item of entry.versions) {
    const compatibility = item.compatibility.compatible || item.compatibility.exempted ? '✓' : '×'
    const update = item.update ? ` · ${t('plugins-market-version-update')}` : ''
    lines.push(`${compatibility} ${cell(item.version)} · ${cell(item.install.spec)}${item.install.registry ? ` · ${cell(item.install.registry)}` : ''}${update}`)
  }
  const detailVersion = version ?? entry.defaultVersion
  if (!detailVersion) return lines
  const selected = entryVersion(entry, detailVersion)
  try {
    const details = await market.readEntryDetail(url, name, selected.version, getLang() === 'zh' ? 'zh-CN' : 'en')
    if (details.status === 'found') lines.push(...details.markdown.split(/\r?\n/u, 40).map(cell))
  } catch (error) {
    lines.push(t('plugins-market-failed', { reason: cell(error instanceof Error ? error.message : error) }))
  }
  return lines
}

export async function pluginMarketLines(ctx: Context, args: string): Promise<string[]> {
  const [, action, url, ...rest] = args.trim().split(/\s+/u)
  try {
    const market = marketOf(ctx)
    if (!action || action === 'list') {
      const indexes = market.listIndexes().map(index => `${marketText(index.title) || cell(index.url)} · ${cell(index.url)}${index.error ? ` · ${cell(index.error)}` : ''}`)
      return [...indexes, ...usage()]
    }
    if ((action === 'add' || action === 'remove') && url && rest.length === 0) {
      await editIndexes(market, action, url)
      return [t('plugins-market-saved'), ...market.listIndexes().map(index => cell(index.url))]
    }
    if (action === 'search' && url) return await search(market, url, rest)
    if (action === 'show' && url && rest[0] && rest.length <= 2) return await describe(market, url, rest[0], rest[1])
    return usage()
  } catch (error) {
    return [t('plugins-market-failed', { reason: cell(error instanceof Error ? error.message : error) })]
  }
}
