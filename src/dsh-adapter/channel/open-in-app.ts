import type { Context } from '@deepseek-ai/cordis'
import type { WebEntryUrl, WebServer } from '@deepseek-ai/dsh-host-webserver'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isAbsolute } from 'node:path'
import { cleanRenderText } from '../../channel/sanitize.js'
import { t } from '../../i18n.js'
import type { DshChannelBinding } from './binding.js'
import type { ChannelOwner } from './owner.js'
import type { ChannelState } from './types.js'

interface Connection {
  authenticatedUrl?(baseUrl: string): string
}

/** 0.2 signs the URL on Connection. Later hosts collect it from the
 * authentication provider mounted beside that same WebServer. */
function connectUrl(ctx: Context, server: WebServer, connection: Connection, origin: string): URL | undefined {
  const target = new URL('/connect', origin)
  let signed = connection.authenticatedUrl?.(target.href)
  if (signed === undefined) {
    const entries: WebEntryUrl[] = []
    ctx.emit(server, 'webserver/entry-url', target.href, entries)
    signed = entries.find(entry => entry.open)?.url
  }
  if (!signed) return undefined
  const url = new URL(signed)
  if (url.origin !== target.origin || url.pathname !== target.pathname || url.username || url.password) return undefined
  return url
}

// Application IDs and launch behavior belong to the official Host catalog.
// These labels are presentation only, and new IDs remain selectable.
const appLabels = new Map(Object.entries({
  finder: 'Finder',
  explorer: 'File Explorer',
  cursor: 'Cursor',
  vscode: 'VS Code',
  vscodeinsiders: 'VS Code Insiders',
  windsurf: 'Windsurf',
  zed: 'Zed',
  sublimetext: 'Sublime Text',
  xcode: 'Xcode',
  androidstudio: 'Android Studio',
  intellij: 'IntelliJ IDEA',
  pycharm: 'PyCharm',
  webstorm: 'WebStorm',
  phpstorm: 'PhpStorm',
  goland: 'GoLand',
  rider: 'Rider',
  rustrover: 'RustRover',
  fork: 'Fork',
  sourcetree: 'Sourcetree',
  github: 'GitHub Desktop',
  tower: 'Tower',
  gitkraken: 'GitKraken',
  smartgit: 'SmartGit',
  sublimemerge: 'Sublime Merge',
  ghostty: 'Ghostty',
  warp: 'Warp',
  iterm: 'iTerm2',
  kitty: 'kitty',
  terminal: 'Terminal',
  windowsterminal: 'Windows Terminal',
  gitbash: 'Git Bash',
  gnometerminal: 'GNOME Terminal',
  konsole: 'Konsole',
}))

function appLabel(id: string): string {
  return id === 'filemanager' ? t('open-in-files') : appLabels.get(id) ?? id
}

interface HostResponse {
  status: number | undefined
  cookie: string | undefined
  text: string
}

/** Use the composition's own listener directly. Proxy configuration for
 * provider traffic must never carry a Host launch token or session cookie. */
function request(url: URL, signal: AbortSignal, options: { cookie?: string; body?: string } = {}): Promise<HostResponse> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const headers: Record<string, string> = {}
    if (options.cookie !== undefined) headers.cookie = options.cookie
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json'
      headers['content-length'] = String(Buffer.byteLength(options.body))
    }
    const req = send(url, {
      agent: false,
      headers,
      method: options.body === undefined ? 'GET' : 'POST',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    }, response => {
      let text = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => { text += chunk })
      response.on('error', reject)
      response.on('end', () => resolve({
        status: response.statusCode,
        cookie: response.headers['set-cookie']?.[0]?.split(';', 1)[0],
        text,
      }))
    })
    req.on('error', reject)
    req.end(options.body)
  })
}

export function createOpenInAppAction(ctx: Context, deps: {
  binding: Pick<DshChannelBinding, 'capture' | 'isCurrent'>
  owner: Pick<ChannelOwner, 'current' | 'signal'>
  notify: ChannelState['notify']
}) {
  let pending: AbortController | undefined
  let auth: { connection: Connection; origin: string; cookie: string } | undefined
  const cancel = (): void => pending?.abort()

  const openInApp: ChannelState['openInApp'] = async select => {
    if (pending !== undefined || !deps.owner.current()) return
    const connection = ctx.get('connection') as Connection | undefined
    const server = ctx.get('webServer') as WebServer | undefined
    if (!connection || typeof server?.getOrigin !== 'function') {
      deps.notify(t('open-in-unavailable'), { color: 'warning' })
      return
    }
    const capture = deps.binding.capture()
    const directory = capture.agent.session.header.cwd
    if (directory === undefined || !isAbsolute(directory)) {
      deps.notify(t('open-in-no-directory'), { color: 'warning' })
      return
    }

    const controller = new AbortController()
    pending = controller
    const signal = AbortSignal.any([controller.signal, deps.owner.signal])
    const current = (): boolean => !signal.aborted && deps.owner.current() && deps.binding.isCurrent(capture)
    try {
      const origin = server.getOrigin()
      if (auth?.connection !== connection || auth.origin !== origin) {
        // The launch token is exchanged by the official Connection route.
        // The redirect is only the exchange result and is never followed.
        const url = connectUrl(ctx, server, connection, origin)
        if (!url) {
          deps.notify(t('open-in-unavailable'), { color: 'warning' })
          return
        }
        const response = await request(url, signal)
        if (response.status !== 302 || response.cookie === undefined) throw new Error('connect')
        auth = { connection, origin, cookie: response.cookie }
      }
      const { cookie } = auth
      const response = await request(new URL('/open-in-app/apps', origin), signal, { cookie })
      if (!current()) return
      if (response.status === 404) {
        deps.notify(t('open-in-unavailable'), { color: 'warning' })
        return
      }
      if (response.status === 401) auth = undefined
      if (response.status !== 200) throw new Error('catalog')
      const { apps } = JSON.parse(response.text) as { apps: readonly string[] }
      const choices = apps.map(id => ({ id, label: cleanRenderText(appLabel(id), 120) }))
        .filter(choice => choice.label !== '')
      if (choices.length === 0) {
        deps.notify(t('open-in-no-apps'), { color: 'warning' })
        return
      }
      const labelDirectory = cleanRenderText(directory, 120)
      const selected = await select(
        t('open-in-title', { directory: labelDirectory }),
        choices,
        signal,
      )
      const choice = choices.find(choice => choice.id === selected)
      if (choice === undefined || !current()) return
      const opened = await request(new URL('/open-in-app/open', origin), signal, {
        cookie,
        body: JSON.stringify({ app: choice.id, path: directory }),
      })
      if (!current()) return
      if (opened.status === 401) auth = undefined
      if (opened.status === 200) {
        deps.notify(t('open-in-opened', { app: choice.label }))
      } else if (opened.status === 404) {
        deps.notify(t('open-in-missing-directory', { directory: labelDirectory }), { color: 'error' })
      } else {
        deps.notify(t('open-in-launch-failed', { app: choice.label }), { color: 'error' })
      }
    } catch {
      // A transport error may contain the launch URL, so report only the phase
      // the user observes. Session switches and teardown retire the action.
      if (current()) deps.notify(t('open-in-request-failed'), { color: 'error' })
    } finally {
      pending = undefined
    }
  }
  return { openInApp, cancel }
}
