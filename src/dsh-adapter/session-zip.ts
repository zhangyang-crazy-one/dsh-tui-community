import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { link, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

/** Use the same persisted logs, descendant traversal and attachment writer as Desktop. */
export async function exportSessionZip(
  ctx: Context,
  id: Agent['session']['id'],
  cwd: string,
  signal: AbortSignal,
  current: () => boolean,
): Promise<string | null | undefined> {
  const archive = await import('@deepseek-ai/dsh-session-log-export').catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ERR_MODULE_NOT_FOUND'
      && error.message.includes("'@deepseek-ai/dsh-session-log-export'")) return undefined
    throw error
  })
  if (!archive?.sessionLogExportDeps || !archive.streamSessionLogZip) return undefined
  const { sessionQuery, sessionPersistence, attachments, sessions } = archive.sessionLogExportDeps(ctx)
  if (!sessionQuery || !sessionPersistence || !attachments) return undefined
  const services = { sessionQuery, sessionPersistence, attachments, sessions }
  await archive.flushLiveSessionLog(services, id, signal)
  const root = await archive.readSessionLogText(sessionPersistence, id, signal)
  if (root === undefined || !current()) return null

  // Write privately next to the destination. A hard link publishes a complete
  // archive without replacing an existing file or following a target symlink.
  const name = archive.sessionLogZipFilename(id)
  const folder = await mkdtemp(join(cwd, '.dsh-export-'))
  const staging = join(folder, 'archive.zip')
  try {
    const zip = archive.streamSessionLogZip(services, root, id, true, archive.DEFAULT_SESSION_LOG_COMPRESSION_LEVEL, signal)
    await pipeline(zip, createWriteStream(staging, { flags: 'wx', mode: 0o600 }), { signal })
    if (!current()) return null
    let target = join(cwd, name)
    try {
      await link(staging, target)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error
      if (!current()) return null
      target = join(cwd, `${name.slice(0, -4)}-${randomUUID()}.zip`)
      await link(staging, target)
    }
    return target
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
