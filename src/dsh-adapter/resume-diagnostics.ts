import { t } from '../i18n.js'
import { StartupOpenError } from './channel/state.js'

// The running host can load a different physical copy of the session package.
export function isSessionAlreadyOwned(error: unknown): boolean {
  return error !== null && typeof error === 'object' && 'name' in error && error.name === 'SessionAlreadyOwnedError'
}

export function startupResumeError(error: unknown, sessionId: string): Error {
  if (isSessionAlreadyOwned(error)) {
    // Keep Desktop's longer session-<uuid> on its own notice row at 56 columns.
    return new StartupOpenError(
      `${t('startup-resume-in-use')}\n${t('resume-owned-elsewhere')}\ndsh-tui --resume ${sessionId}`,
      `dsh-tui --resume <id>\n${sessionId}`,
      { cause: error },
    )
  }
  const reason = error instanceof Error ? error.message : String(error)
  return new Error(`${reason}\ndsh-tui: cannot resume session "${sessionId}"`, { cause: error })
}
