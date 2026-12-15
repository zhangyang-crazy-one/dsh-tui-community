import React from 'react'

/** Only Chat owns the parked composer and its staged attachments. */
export const ScheduleDraftContext = React.createContext<((text: string) => Promise<boolean>) | undefined>(undefined)

export const recommendations = [
  { title: 'schedules-brief', prompt: 'schedules-brief-prompt' },
  { title: 'schedules-week', prompt: 'schedules-week-prompt' },
  { title: 'schedules-issues', prompt: 'schedules-issues-prompt' },
  { title: 'schedules-plugins', prompt: 'schedules-plugins-prompt' },
  { title: 'schedules-papers', prompt: 'schedules-papers-prompt' },
  { title: 'schedules-branches', prompt: 'schedules-branches-prompt' },
  { title: 'schedules-weather', prompt: 'schedules-weather-prompt' },
  { title: 'schedules-workout', prompt: 'schedules-workout-prompt' },
] as const
