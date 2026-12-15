import { lstatSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { dirname, isAbsolute } from 'node:path'

export const scheduleMethods = [
  'schedule/catalog', 'schedule/view', 'schedule/history', 'schedule/edit', 'schedule/create', 'schedule/run',
  'schedule/list', 'schedule/deliveryLimits', 'schedule/agent-create', 'schedule/agent-edit',
  'schedule/changed', 'schedule/deleteInactive',
] as const
export type ScheduleMethod = typeof scheduleMethods[number]

export const REQUEST_LIMIT = 128 * 1024
export const RESPONSE_LIMIT = 16 * 1024 * 1024
export const TIMEOUT_MS = 10_000

export function validateSocketDirectory(socketPath: string): void {
  if (typeof process.getuid !== 'function' || typeof socketPath !== 'string' || !isAbsolute(socketPath)) {
    throw new Error('Desktop schedules require an absolute Unix socket path.')
  }
  const directory = lstatSync(dirname(socketPath))
  if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o077) !== 0) {
    throw new Error('The Desktop schedules socket must be in an owner-only directory.')
  }
}

export async function readBody(message: IncomingMessage, limit: number): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of message.iterator({ destroyOnReturn: false })) {
    const bytes = chunk as Buffer
    size += bytes.length
    if (size > limit) throw new Error('The Desktop schedules message exceeds the size limit.')
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
