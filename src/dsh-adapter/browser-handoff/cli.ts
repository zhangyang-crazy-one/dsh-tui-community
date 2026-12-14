import { lstatSync } from 'node:fs'
import { createConnection, type Socket } from 'node:net'
import { dirname, isAbsolute } from 'node:path'
import { createInterface } from 'node:readline'
import { parseArgs, stripVTControlCharacters } from 'node:util'
import { encodeSixel } from '../../ink/sixel-codec.js'
import { DEFAULT_TERMINAL_CELL_SIZE } from '../../ink/terminal-image.js'
import { truncateToWidth } from '../../ink/truncateToWidth.js'
import { wrapTextLines } from '../../ink/wrap-text.js'

const USAGE = 'Usage: dsh-tui browser --session ID [--tab ID] [--socket PATH] [--sixel]\n'
const HELP = 'click X Y · text TEXT · key KEY · scroll N · back · forward · reload · refresh · reveal · quit\nX/Y are percentages of the preview. Keys include Enter, Tab, Escape, Backspace and arrow keys.'
const RESPONSE_LIMIT = 5 * 1024 * 1024
const TIMEOUT = 10_000

interface Frame {
  width: number
  height: number
  pixels: Buffer
  title: string
  url: string
  back: boolean
  forward: boolean
}

/** List or take control of an exact live Browser tab on the current user's Desktop. */
export async function browserHandoff(argv: string[]): Promise<number> {
  let socket: Socket | undefined
  try {
    const { values } = parseArgs({ args: argv, options: {
      socket: { type: 'string' }, session: { type: 'string' }, tab: { type: 'string' },
      sixel: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    } })
    const { session, tab } = values
    if (values.help) { process.stdout.write(`${USAGE}${HELP}\n`); return 0 }
    if (!session) { process.stderr.write(USAGE); return 2 }
    const path = values.socket ?? process.env.DSH_DESKTOP_BROWSER_SOCKET
    if (path === undefined) throw new Error('Set DSH_DESKTOP_BROWSER_SOCKET or pass --socket.')
    verifySocket(path)
    if (tab && (!process.stdin.isTTY || !process.stdout.isTTY)) throw new Error('Attaching a Browser tab requires an interactive terminal.')
    socket = createConnection(path)
    // The socket iterator handles failures while awaiting replies. This listener
    // also covers disconnects while the command prompt owns the wait.
    socket.on('error', () => {})
    const responses = messages(socket)
    const connection = socket
    const request = async (command: object): Promise<Record<string, unknown>> => {
      const timer = setTimeout(() => connection.destroy(), TIMEOUT)
      try {
        await new Promise<void>((resolve, reject) => {
          connection.write(`${JSON.stringify(command)}\n`, error => { if (error == null) resolve(); else reject(error) })
        })
        const { value } = await responses.next()
        if (!isRecord(value)) throw new Error('Desktop Browser handoff disconnected.')
        if (typeof value.error === 'string') throw new Error(safeText(value.error))
        return value
      } finally { clearTimeout(timer) }
    }
    if (!tab) {
      const response = await request({ op: 'list', sessionId: session })
      if (!Array.isArray(response.tabs)) throw new Error('Desktop returned an invalid Browser catalog.')
      if (response.tabs.length === 0) process.stdout.write('This Session has no live Desktop Browser tabs.\n')
      for (const page of response.tabs as unknown[]) {
        if (!isRecord(page) || typeof page.tabId !== 'string' || typeof page.title !== 'string' || typeof page.url !== 'string') continue
        process.stdout.write(`${safeText(page.tabId)}  ${safeText(page.title)}  ${safeText(page.url)}${page.visible === true ? '' : '  (hidden)'}\n`)
      }
      return 0
    }
    const response = await request({ op: 'attach', sessionId: session, tabId: tab })
    if (response.attached !== true) throw new Error('Desktop could not attach this Browser tab.')
    return await interact(connection, request, values.sixel === true)
  } catch (error) {
    process.stderr.write(`dsh-tui browser: ${safeText(error instanceof Error ? error.message : String(error))}\n`)
    return 1
  } finally { socket?.destroy() }
}

async function interact(socket: Socket, request: (command: object) => Promise<Record<string, unknown>>, sixel: boolean): Promise<number> {
  const output = process.stdout
  const input = createInterface({ input: process.stdin, output, terminal: true, prompt: 'browser> ' })
  let disconnected = false
  const end = (): void => { disconnected = true; input.close() }
  const stop = (): void => { input.close() }
  socket.once('close', end)
  input.on('SIGINT', stop)
  process.once('SIGTERM', stop)
  let frame: Frame | undefined
  const refresh = async (notice = ''): Promise<void> => {
    const [columns, rows] = output.getWindowSize()
    const cell = DEFAULT_TERMINAL_CELL_SIZE
    const width = Math.max(1, columns - 1)
    const footer = wrapTextLines(HELP, width).slice(0, Math.max(0, rows - 7)).map(line => line.text)
    if (notice) footer.push(truncateToWidth(safeText(notice), width))
    const usable = Math.max(1, rows - footer.length - 5)
    frame = undefined
    output.write('\x1b[H\x1b[2JLoading preview…')
    try {
      frame = decodeFrame(await request({ op: 'view',
        columns: Math.max(1, Math.min(sixel ? 960 : 140, sixel ? (columns - 2) * cell.width : columns - 2)),
        rows: Math.max(2, Math.min(sixel ? 800 : 100, sixel ? usable * cell.height : usable * 2)),
      }))
      const text = sixel ? await sixelFrame(frame) : colorFrame(frame)
      const history = [frame.back ? '← Back' : '', frame.forward ? 'Forward →' : ''].filter(Boolean).join('   ')
      const header = [frame.title, frame.url, history].map(line => truncateToWidth(line, width))
      output.write(`\x1b[H\x1b[2J${header.join('\n')}\n${text}`)
    } catch (error) {
      frame = undefined
      output.write(`\x1b[H\x1b[2J${safeText(error instanceof Error ? error.message : String(error))}\n`)
    }
    output.write(`\x1b[${Math.max(1, rows - footer.length)};1H${footer.join('\n')}\n`)
  }
  try {
    output.write('\x1b[?1049h')
    await refresh()
    if (disconnected) throw new Error('Desktop Browser handoff disconnected.')
    input.prompt()
    for await (const line of input) {
      const name = line.trim().split(/\s/u, 1)[0]
      if (name === 'quit' || name === 'q' || disconnected) break
      if (!name || name === 'refresh') await refresh()
      else {
        let notice = ''
        try {
          const command = parseCommand(line, frame)
          output.write('\x1b[H\x1b[2JUpdating page…')
          await request(command)
        } catch (error) { notice = error instanceof Error ? error.message : String(error) }
        if (disconnected) break
        await refresh(notice)
      }
      if (!disconnected) input.prompt()
    }
    if (disconnected) throw new Error('Desktop Browser handoff disconnected.')
    return 0
  } finally {
    input.close()
    socket.removeListener('close', end)
    process.removeListener('SIGTERM', stop)
    output.write('\x1b[0m\x1b[?25h\x1b[?1049l')
  }
}

function verifySocket(path: string): void {
  if (!isAbsolute(path) || process.getuid === undefined) throw new Error('Browser handoff requires an absolute Unix socket path.')
  const directory = lstatSync(dirname(path))
  if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o077) !== 0) {
    throw new Error('Browser handoff requires an owner-only socket directory.')
  }
  const file = lstatSync(path)
  if (!file.isSocket() || file.uid !== process.getuid()) throw new Error('The configured path is not an owner socket.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function* messages(socket: Socket): AsyncGenerator<unknown> {
  let buffer: Buffer = Buffer.alloc(0)
  for await (const chunk of socket.iterator({ destroyOnReturn: false })) {
    buffer = Buffer.concat([buffer, chunk as Buffer])
    for (let end = buffer.indexOf(10); end >= 0; end = buffer.indexOf(10)) {
      if (end > RESPONSE_LIMIT) throw new Error('Desktop Browser response exceeded the size limit.')
      const line = buffer.toString('utf8', 0, end)
      buffer = buffer.subarray(end + 1)
      yield JSON.parse(line) as unknown
    }
    if (buffer.length > RESPONSE_LIMIT) throw new Error('Desktop Browser response exceeded the size limit.')
  }
}

function safeText(value: string): string {
  return stripVTControlCharacters(value).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu, ' ').slice(0, 1024)
}

function decodeFrame(value: Record<string, unknown>): Frame {
  const { width, height, title, url, back, forward } = value
  if (typeof width !== 'number' || typeof height !== 'number' || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
    || width < 1 || width > 960 || height < 1 || height > 800 || typeof value.pixels !== 'string'
    || typeof title !== 'string' || typeof url !== 'string' || typeof back !== 'boolean' || typeof forward !== 'boolean') {
    throw new Error('Desktop returned an invalid Browser preview.')
  }
  const pixels = Buffer.from(value.pixels, 'base64')
  if (pixels.length !== width * height * 4) throw new Error('Desktop returned an incomplete Browser preview.')
  return { width, height, pixels, title: safeText(title), url: safeText(url), back, forward }
}

function parseCommand(line: string, frame: Frame | undefined): object {
  const value = line.trimStart()
  const [op, ...args] = value.trimEnd().split(/\s+/u)
  if (op === 'text' && /^text\s+\S/u.test(value)) return { op, text: value.replace(/^text\s/u, '') }
  if (op === 'key' && args.length === 1) return { op, key: args[0] }
  if (args.length === 0 && ['back', 'forward', 'reload', 'reveal'].includes(op ?? '')) return { op }
  if (op === 'click' || op === 'scroll') {
    if (frame === undefined) throw new Error('Refresh the preview before pointing at the page.')
    const [x, y] = op === 'scroll' ? [50, 50] : args.map(Number)
    if (op === 'click' && (args.length !== 2 || ![x, y].every(point => Number.isFinite(point) && point! >= 0 && point! <= 100))) {
      throw new Error('Enter click followed by two percentages from 0 to 100.')
    }
    const delta = op === 'scroll' ? Number(args[0]) : undefined
    if (op === 'scroll' && (args.length !== 1 || !Number.isSafeInteger(delta) || Math.abs(delta!) > 1200)) {
      throw new Error('Enter scroll followed by a pixel delta from -1200 to 1200.')
    }
    return { op, x: Math.round(x! * (frame.width - 1) / 100), y: Math.round(y! * (frame.height - 1) / 100), delta }
  }
  throw new Error('Unknown Browser command.')
}

async function sixelFrame(frame: Frame): Promise<string> {
  const { width, height, pixels } = frame
  const data = new Uint8Array(pixels.length)
  for (let i = 0; i < pixels.length; i += 4) {
    data[i] = pixels[i + 2]!
    data[i + 1] = pixels[i + 1]!
    data[i + 2] = pixels[i]!
    data[i + 3] = pixels[i + 3]!
  }
  const raster = await encodeSixel({ source: { data, width, height }, width, height, presentation: 'preview', background: '#ffffff' })
  return raster.data
}

function colorFrame({ width, height, pixels }: Frame): string {
  const lines: string[] = []
  for (let y = 0; y < height; y += 2) {
    let row = ''
    for (let x = 0; x < width; x++) {
      const top = (y * width + x) * 4
      const bottom = ((Math.min(y + 1, height - 1)) * width + x) * 4
      row += `\x1b[38;2;${pixels[top + 2]};${pixels[top + 1]};${pixels[top]}m\x1b[48;2;${pixels[bottom + 2]};${pixels[bottom + 1]};${pixels[bottom]}m▀`
    }
    lines.push(`${row}\x1b[0m`)
  }
  return lines.join('\n')
}
