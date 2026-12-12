import { lstatSync } from 'node:fs'
import { request } from 'node:http'
import type { ScheduleDirectory } from '../schedule-scene.js'
import { isRecord, readBody, RESPONSE_LIMIT, TIMEOUT_MS, type ScheduleMethod, validateSocketDirectory } from './protocol.js'

export function desktopScheduleClient(socketPath: string): ScheduleDirectory {
  async function call<T>(method: ScheduleMethod, args: object): Promise<T> {
    let answer: unknown
    try {
      validateSocketDirectory(socketPath)
      const target = lstatSync(socketPath)
      if (!target.isSocket() || target.uid !== process.getuid?.()) {
        throw new Error('The configured path is not an owner socket.')
      }
      answer = await new Promise<unknown>((resolve, reject) => {
        const body = JSON.stringify(args)
        const requestToDesktop = request({
          socketPath,
          path: `/${method}`,
          method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
          signal: AbortSignal.timeout(TIMEOUT_MS),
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
      throw new Error('Could not reach the configured Desktop schedules service.', { cause })
    }
    const result = isRecord(answer) ? answer.result : undefined
    if (isRecord(result) && result.ok === true && 'value' in result) return result.value as T
    if (isRecord(result) && result.ok === false && isRecord(result.error) && typeof result.error.message === 'string') {
      throw new Error(result.error.message)
    }
    throw new Error('The Desktop schedules service returned an invalid response.')
  }

  return {
    catalog: () => call('schedule/catalog', {}),
    view: request => call('schedule/view', { request }),
    history: request => call('schedule/history', { request }),
    edit: request => call('schedule/edit', { request }),
    create: request => call('schedule/create', { request }),
    run: request => call('schedule/run', { request }),
  }
}
