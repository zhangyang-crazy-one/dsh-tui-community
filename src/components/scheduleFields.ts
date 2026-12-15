import type { ScheduleDirectory } from '../dsh-adapter/schedule-scene.js'

export type Task = Awaited<ReturnType<ScheduleDirectory['catalog']>>[number]
type CreateRequest = Parameters<ScheduleDirectory['create']>[0]
type Timing = CreateRequest['timing']
type Target = NonNullable<CreateRequest['target']>

export function linkedSession(task: Task) {
  return task.target.kind === 'new' ? task.lastDelivery?.targetSessionId : task.target.sessionId
}

export function nextRun(task: Task): string {
  const floor = task.deliveryFloorEndsAt
  return task.status === 'active' && floor && Date.parse(floor) > Date.parse(task.scheduledAt) ? floor : task.scheduledAt
}

/** Keep the host's time zone, precision and original rule kind when editing. */
export function timingText(task: Task): string {
  switch (task.kind) {
    case 'at': return task.scheduledAt
    case 'after': return `after ${task.afterSeconds}`
    case 'every': return `every ${task.everySeconds}`
    case 'daily': return `daily ${task.timeZone} ${task.time}`
    case 'weekly': return `weekly ${task.timeZone} ${task.time} ${task.weekdays.join(',')}`
    case 'cron': return `cron ${task.timeZone} ${task.expression}`
    case 'rrule': return task.rrule
  }
}

/** Parse the terminal field only. Schedule validates calendars, zones and rates. */
export function timingInput(text: string): Timing {
  const value = text.trim()
  if (/^(?:DTSTART|RRULE)[:;]/iu.test(value)) return { kind: 'rrule', rrule: value }
  const parts = value.split(/\s+/u)
  const [kind, zone, time, days] = parts
  if (kind === 'cron' && zone && time) {
    return { kind, cron: { time_zone: zone, expression: parts.slice(2).join(' ') } }
  }
  if (kind === 'after' && zone && !time) return { kind, after_seconds: Number(zone) }
  if (kind === 'every' && zone && !time) return { kind, every_seconds: Number(zone) }
  if (kind === 'daily' && zone && time && !days) return { kind, daily: { time_zone: zone, time } }
  if (kind === 'weekly' && zone && time && days && parts.length === 4) {
    return { kind, weekly: { time_zone: zone, time, weekdays: days.split(',').map(Number) } }
  }
  return { kind: 'at', at: value }
}

export function targetDraft(target: Task['target']) {
  if (target.kind === 'session') return { destination: String(target.sessionId), cwd: '' }
  return { destination: target.kind === 'new' ? 'new' : '', cwd: target.create.cwd ?? '' }
}

export function draftTarget(draft: ReturnType<typeof targetDraft>, previous?: Task['target']): Target {
  const destination = draft.destination.trim()
  if (destination && destination !== 'reuse' && destination !== 'new') {
    return { kind: 'session', sessionId: destination as Extract<Task['target'], { kind: 'session' }>['sessionId'] }
  }
  const cwd = draft.cwd.trim()
  const agentPreset = previous?.kind === 'session' ? undefined : previous?.create.agentPreset
  const create = { ...(agentPreset ? { agentPreset } : {}), ...(cwd ? { cwd } : {}) }
  return { kind: destination === 'new' ? 'new' : 'new_once', create }
}

// Replacing new_once reserves a fresh Session even with identical settings.
export function sameTarget(previous: Task['target'], next: Target): boolean {
  if (previous.kind === 'session') return next.kind === 'session' && previous.sessionId === next.sessionId
  return next.kind === previous.kind && (previous.create.cwd ?? '') === (next.create?.cwd ?? '')
}
