import { once } from 'node:events'
import { createConnection, type Socket } from 'node:net'
import type { WriteStream } from 'node:tty'
import { parseArgs } from 'node:util'
import { MAX_RESPONSE_BYTES, readMessages, requirePrivateSocketDirectory, writeMessage, type HandoffFrame, type TerminalCommand } from './wire.js'

const usage = `Usage: dsh-tui terminal --socket PATH --session ID [--id TERMINAL_ID]
Omit --id to list the session's terminals. Press Ctrl+] to detach.`

const detachKey = '\x1d'
const enterScreen = '\x1b[?1049h'
const leaveScreen = '\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[0m\x1b[?25h\x1b[?1049l'

export async function main(args: string[]): Promise<number> {
  let socket: Socket | undefined
  try {
    const { values } = parseArgs({
      args,
      options: {
        socket: { type: 'string' },
        session: { type: 'string' },
        id: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    })
    if (values.help) {
      console.log(usage)
      return 0
    }
    if (!values.socket || !values.session) throw new Error(usage)
    if (values.id !== undefined && (!process.stdin.isTTY || !process.stdout.isTTY)) {
      throw new Error('Attaching to a terminal requires an interactive TTY.')
    }
    requirePrivateSocketDirectory(values.socket)
    socket = createConnection({ path: values.socket })
    // The iterator and connection promise both report socket errors to their
    // callers. Keep an error listener in place between those two phases.
    socket.on('error', () => {})
    await once(socket, 'connect')
    const frames = readMessages(socket, MAX_RESPONSE_BYTES) as AsyncGenerator<HandoffFrame>
    if (values.id === undefined) {
      await writeMessage(socket, { type: 'list', sessionId: values.session })
      const { value } = await frames.next()
      if (value?.type !== 'list') throw new Error(value?.type === 'error' ? value.message : 'Terminal list unavailable.')
      console.log(JSON.stringify(value.terminals, null, 2))
      return 0
    }
    await writeMessage(socket, { type: 'attach', sessionId: values.session, terminalId: values.id })
    const { value: snapshot } = await frames.next()
    if (snapshot?.type !== 'snapshot') {
      throw new Error(snapshot?.type === 'error' ? snapshot.message : 'Terminal snapshot unavailable.')
    }
    await attach(socket, frames, snapshot)
    return 0
  } catch (error) {
    console.error(`dsh-tui terminal: ${error instanceof Error ? error.message : 'Terminal handoff failed.'}`)
    return 1
  } finally {
    socket?.destroy()
  }
}

async function attach(
  socket: Socket,
  frames: AsyncGenerator<HandoffFrame>,
  snapshot: Extract<HandoffFrame, { type: 'snapshot' }>,
): Promise<void> {
  const { stdin, stdout } = process
  const wasRaw = stdin.isRaw
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
  let stopped = false
  let running = snapshot.info.state === 'running'
  let writable = snapshot.writable
  let resizePending = true
  let sequence = 0
  let outstanding = 0
  let sendError: unknown
  const input: string[] = []

  const stop = (): void => {
    stopped = true
    stdin.pause()
    socket.destroy()
  }
  const pump = (): void => {
    if (stopped || outstanding !== 0 || !writable) return
    let command: TerminalCommand
    if (resizePending) {
      resizePending = false
      command = {
        type: 'resize',
        sequence: ++sequence,
        cols: Math.max(1, Math.min(stdout.columns, 500)),
        rows: Math.max(1, Math.min(stdout.rows, 200)),
      }
    } else {
      const data = input.shift()
      if (data === undefined) {
        stdin.resume()
        return
      }
      command = { type: 'write', sequence: ++sequence, data, typed: true }
    }
    outstanding = command.sequence
    void writeMessage(socket, command).catch(error => {
      if (stopped) return
      sendError = error
      stop()
    })
  }
  const onInput = (data: string): void => {
    if (data.includes(detachKey)) {
      stop()
      return
    }
    if (!writable) return
    stdin.pause()
    input.push(...data.match(/.{1,4096}/gsu) ?? [])
    pump()
  }
  const onResize = (): void => {
    resizePending = true
    pump()
  }

  try {
    for (const signal of signals) process.once(signal, stop)
    stdin.setRawMode(true)
    stdin.setEncoding('utf8')
    await output(stdout, enterScreen + snapshot.screen)
    stdin.on('data', onInput)
    stdout.on('resize', onResize)
    pump()
    for await (const frame of frames) {
      switch (frame.type) {
        case 'output':
          await output(stdout, frame.data)
          break
        case 'state':
          running = frame.info.state === 'running'
          writable = frame.writable
          if (!writable) {
            input.length = 0
            stdin.resume()
          }
          pump()
          break
        case 'ack':
          if (frame.sequence !== outstanding) throw new Error('Unexpected terminal acknowledgement.')
          outstanding = 0
          if (frame.refusal !== undefined) {
            writable = false
            input.length = 0
            stdin.resume()
          }
          pump()
          break
        case 'error':
          throw new Error(frame.message)
      }
    }
  } catch (error) {
    if (!stopped) throw error
  } finally {
    for (const signal of signals) process.off(signal, stop)
    stdout.off('resize', onResize)
    stdin.off('data', onInput)
    stdin.pause()
    stdin.setRawMode(wasRaw)
    await output(stdout, leaveScreen)
  }
  if (sendError !== undefined) throw sendError
  if (!stopped && running) throw new Error('Disconnected from the Host while the terminal was running.')
}

function output(stream: WriteStream, data: string): Promise<void> {
  return new Promise((resolve, reject) => {
    stream.write(data, error => {
      if (error == null) resolve()
      else reject(error)
    })
  })
}
