import type { Agent } from '@deepseek-ai/dsh-agent'
import type { DynamicCordisInventoryRow, DynamicCordisRunnerService } from '@deepseek-ai/dsh-cordis-host-runner'
import { cleanScalarText } from '../channel/sanitize.js'
import { t } from '../i18n.js'
import { concreteService } from './host-access.js'
import type { TuiDialogSelectOption, TuiDialogStore } from './dialogs.js'

type Runner = Pick<DynamicCordisRunnerService, 'inventory' | 'run' | 'stopFromPanel' | 'undefineFromPanel'>

/** Inventory is Host-wide. Only present definitions owned by the bound session. */
export async function manageCordisPlugins(
  getRunner: () => Runner | undefined,
  agent: Agent | undefined,
  dialogs: TuiDialogStore,
  sameBinding: () => boolean,
): Promise<string[]> {
  const runner = getRunner()
  if (!agent || !runner || typeof runner.inventory !== 'function' || typeof runner.run !== 'function'
    || typeof runner.stopFromPanel !== 'function' || typeof runner.undefineFromPanel !== 'function') {
    return [t('cordis-unavailable')]
  }
  // Cordis gives each access its own caller-bound proxy, even for one service.
  const isCurrent = () => {
    const live = getRunner()
    return sameBinding() && live !== undefined && concreteService(live) === concreteService(runner)
  }
  const inventory = () => runner.inventory().filter(row => row.agentId === agent.id)
  const entries = inventory().flatMap(row => row.packages.map(pkg => ({ row, pkg })))
  if (!entries.length) return [t('cordis-empty')]
  const id = await dialogs.ask({
    kind: 'select', title: t('cordis-title'),
    options: entries.map(({ row, pkg }) => {
      const active = row.activeRun?.packageId === pkg.packageId
      const attempt = row.latestRun?.packageId === pkg.packageId ? row.latestRun : undefined
      const state = attempt?.status ?? (active ? 'running' : t('cordis-ready'))
      const description = attempt?.error?.message ?? pkg.purpose
      return {
        id: pkg.packageId,
        label: cleanScalarText(`${row.pluginId} · ${pkg.packageId} · ${state} · ${pkg.name}`, 120),
        description: cleanScalarText(description, 400),
      }
    }),
  })
  const selected = entries.find(entry => entry.pkg.packageId === id)
  if (!selected) return []
  if (!isCurrent()) return [t('cordis-changed')]
  const { row, pkg } = selected
  const { pluginId } = row
  const update = row.currentPackageId !== undefined && row.currentPackageId !== pkg.packageId
  const options: TuiDialogSelectOption[] = []
  if (pkg.hasHostHalf && !pkg.hasClientHalf && row.activeRun?.packageId !== pkg.packageId) {
    options.push({ id: 'run', label: t(update ? 'cordis-update' : 'cordis-run') })
  }
  if (row.activeRun) options.push({ id: 'stop', label: t('cordis-stop', { id: row.activeRun.packageId }) })
  options.push({ id: 'remove', label: t('cordis-remove') })
  const action = await dialogs.ask({
    kind: 'select', options,
    title: cleanScalarText(`${pluginId} · ${pkg.packageId}${pkg.hasClientHalf ? ` · ${t('cordis-client')}` : ''}`, 120),
  })
  if (!options.some(option => option.id === action)) return []
  if (!isCurrent()) return [t('cordis-changed')]
  if (action === 'remove') {
    const confirmed = await dialogs.ask({
      kind: 'confirm', title: t('cordis-confirm', { id: pluginId }), message: t('cordis-remove-all'),
      confirmLabel: t('cordis-remove'), cancelLabel: '',
    })
    if (confirmed !== true) return []
    if (!isCurrent()) return [t('cordis-changed')]
  }
  // A Desktop sharing this Host can change the selection while a dialog is open.
  const live = inventory().find(item => item.pluginId === pluginId)
  if (!live || !sameSelection(row, live)) return [t('cordis-changed')]
  if (action === 'remove') {
    const result = await runner.undefineFromPanel(agent, pluginId)
    return [result.ok ? t('cordis-removed', { id: pluginId }) : cleanScalarText(result.message, 400)]
  }
  if (action === 'stop') {
    const result = await runner.stopFromPanel(agent, pluginId)
    return [result.ok ? t('cordis-stopped', { id: pluginId }) : cleanScalarText(result.message, 400)]
  }
  const result = await runner.run(agent, pluginId, pkg.packageId, update ? 'update' : 'run')
  if (!result.ok) return [cleanScalarText(result.message, 400)]
  const status = result.waitingFor.length ? t('cordis-waiting', { services: result.waitingFor.join(', ') }) : result.status
  return [cleanScalarText(`${pluginId} · ${pkg.packageId} · ${status}`, 400)]
}

/** Package versions are immutable and can only be appended to a live definition. */
function sameSelection(before: DynamicCordisInventoryRow, after: DynamicCordisInventoryRow): boolean {
  return before.packages.length === after.packages.length
    && before.currentPackageId === after.currentPackageId
    && before.activeRun?.pluginRunId === after.activeRun?.pluginRunId
    && before.latestRun?.pluginRunId === after.latestRun?.pluginRunId
    && before.latestRun?.status === after.latestRun?.status
}
