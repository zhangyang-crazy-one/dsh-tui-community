import type { Socket } from 'node:net'
import { lstatSync } from 'node:fs'
import { dirname, isAbsolute } from 'node:path'

export const MAX_COMMAND_BYTES = 128 * 1024
export const MAX_RESPONSE_BYTES = 16 * 1024 * 1024

export interface TerminalInfo {
  readonly id: string
  readonly title: string
  readonly cwd: string
  readonly state: 'running' | 'exited' | 'failed'
  readonly exitCode: number | null
}

export type TerminalCommand =
  | { type: 'write'; sequence: number; data: string; typed: true }
  | { type: 'resize'; sequence: number; cols: number; rows: number }

export type TerminalFrame =
  | { type: 'snapshot'; screen: string; info: TerminalInfo; writable: boolean }
  | { type: 'output'; data: string }
  | { type: 'state'; info: TerminalInfo; writable: boolean }
  | { type: 'ack'; sequence: number; refusal?: string }

export type HandoffFrame = TerminalFrame
  | { type: 'list'; terminals: TerminalInfo[] }
  | { type: 'error'; message: string }

export function requirePrivateSocketDirectory(path: string): void {
  if (typeof process.getuid !== 'function' || typeof path !== 'string' || !isAbsolute(path)) {
    throw new Error('Terminal handoff requires an absolute Unix socket path.')
  }
  const directory = lstatSync(dirname(path))
  if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o077) !== 0) {
    throw new Error('Terminal handoff socket must be in an owner-only directory.')
  }
}

export async function* readMessages(socket: Socket, maxBytes: number): AsyncGenerator<unknown> {
  let pending: Buffer = Buffer.alloc(0)
  for await (const chunk of socket.iterator({ destroyOnReturn: false })) {
    const data = pending.length === 0 ? chunk as Buffer : Buffer.concat([pending, chunk as Buffer])
    let start = 0
    for (let end = data.indexOf(10, start); end !== -1; end = data.indexOf(10, start)) {
      if (end - start > maxBytes) throw new Error('Terminal handoff frame is too large.')
      yield JSON.parse(data.toString('utf8', start, end)) as unknown
      start = end + 1
    }
    pending = data.subarray(start)
    if (pending.length > maxBytes) throw new Error('Terminal handoff frame is too large.')
  }
  if (pending.length !== 0) throw new Error('Incomplete terminal handoff frame.')
}

export function writeMessage(socket: Socket, value: object): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.write(`${JSON.stringify(value)}\n`, error => {
      if (error == null) resolve()
      else reject(error)
    })
  })
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
