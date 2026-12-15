import { lstatSync } from 'node:fs'
import { request } from 'node:http'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type { ScheduleService, ScheduleInputErrorCode } from '@deepseek-ai/dsh-schedule'
import type { ScheduleDirectory, SubscribeSchedules } from '../schedule-scene.js'
import { isRecord, readBody, RESPONSE_LIMIT, TIMEOUT_MS, type ScheduleMethod, validateSocketDirectory } from './protocol.js'

type Limits = ReturnType<ScheduleService['deliveryLimits']>
type DesktopSchedules = ScheduleDirectory & Pick<ScheduleService, 'list' | 'deleteInactive'> & {
  readLimits(): Promise<Limits>
  subscribe: SubscribeSchedules
}

export function desktopScheduleClient(socketPath: string, baseUrl?: string): DesktopSchedules {
  async function call<T>(method: ScheduleMethod, args: object, signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted()
    let answer: unknown
    try {
      validateSocketDirectory(socketPath)
      const target = lstatSync(socketPath)
      if (!target.isSocket() || target.uid !== process.getuid?.()) {
        throw new Error('The configured path is not an owner socket.')
      }
      answer = await new Promise<unknown>((resolve, reject) => {
        const body = JSON.stringify(args)
        const deadline = AbortSignal.timeout(TIMEOUT_MS)
        const requestToDesktop = request({
          socketPath,
          path: `/${method}`,
          method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
          signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
          agent: false,
        }, response => {
          if (response.statusCode !== 200) {
            response.resume()
            reject(new Error(`HTTP ${response.statusCode}`))
            return
          }
          void readBody(response, RESPONSE_LIMIT).then(body => JSON.parse(body) as unknown).then(resolve, reject)
        })
        requestToDesktop.on('error', reject)
        requestToDesktop.end(body)
      })
    } catch (cause) {
      signal?.throwIfAborted()
      throw new Error('Could not reach the configured Desktop schedules service.', { cause })
    }
    const result = isRecord(answer) ? answer.result : undefined
    if (isRecord(result) && result.ok === true && 'value' in result) return result.value as T
    if (isRecord(result) && result.ok === false && isRecord(result.error) && typeof result.error.message === 'string') {
      const { code, details, message } = result.error
      if (baseUrl && code === 'schedule/input-invalid' && isRecord(details) && typeof details.code === 'string') {
        // The preset tests errors against the Schedule class from its own Host.
        const path = createRequire(baseUrl).resolve('@deepseek-ai/dsh-schedule')
        const { ScheduleInputError } = await import(pathToFileURL(path).href) as typeof import('@deepseek-ai/dsh-schedule')
        throw new ScheduleInputError(details.code as ScheduleInputErrorCode, message)
      }
      throw new Error(message)
    }
    throw new Error('The Desktop schedules service returned an invalid response.')
  }

  const subscribe: SubscribeSchedules = listener => {
    const controller = new AbortController()
    const { signal } = controller
    async function watch(): Promise<void> {
      let revision: string | undefined
      let retry = 500
      while (!signal.aborted) {
        try {
          const next = await call<string>('schedule/changed', { revision }, signal)
          if (signal.aborted) return
          if (typeof next !== 'string' || !next) throw new Error('Invalid schedule revision')
          if (next !== revision) listener()
          revision = next
          retry = 500
        } catch {
          if (signal.aborted) return
          listener(false)
          revision = undefined
          await delay(retry, undefined, { signal, ref: false }).catch(() => {})
          retry = Math.min(retry * 2, TIMEOUT_MS)
        }
      }
    }
    void watch()
    return () => controller.abort()
  }

  return {
    subscribe,
    deleteInactive: () => call('schedule/deleteInactive', {}),
    readLimits: () => call('schedule/deliveryLimits', {}),
    list: (request = {}) => call('schedule/list', { request }),
    catalog: () => call('schedule/catalog', {}),
    view: request => call('schedule/view', { request }),
    history: request => call('schedule/history', { request }),
    edit: (request, actorSessionId, signal) => actorSessionId === undefined
      ? call('schedule/edit', { request }, signal)
      : call('schedule/agent-edit', { request, actorSessionId }, signal),
    create: (request, actorSessionId, signal) => actorSessionId === undefined
      ? call('schedule/create', { request }, signal)
      : call('schedule/agent-create', { request, actorSessionId }, signal),
    run: request => call('schedule/run', { request }),
  }
}

/** Let the Host's own preset plugin register tools, permissions and prompt guidance. */
export async function provideDesktopSchedules(ctx: Context): Promise<void> {
  const path = process.env.DSH_TUI_SCHEDULE_SOCKET
  if (path === undefined || ctx.get('schedule', false) !== undefined) return
  const { readLimits, ...client } = desktopScheduleClient(path, ctx.baseUrl ?? import.meta.url)
  let limits: Limits
  try {
    limits = await readLimits()
    if (!Number.isSafeInteger(limits.newSessionIntervalSeconds) || limits.newSessionIntervalSeconds <= 0) {
      throw new Error('Invalid Desktop delivery limits.')
    }
  } catch (error) {
    ctx.logger.warn('Desktop schedule tools unavailable: %s', error instanceof Error ? error.message : String(error))
    return
  }
  ctx.provide('schedule', { ...client, deliveryLimits: () => limits })
}
