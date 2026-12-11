import React from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ScheduleService } from '@deepseek-ai/dsh-schedule'
import { SchedulesPanel } from '../components/SchedulesPanel.js'
import { getHostSceneRuntime } from './scenes.js'

export type ScheduleDirectory = Pick<ScheduleService, 'catalog' | 'view' | 'history' | 'edit'>

/** The terminal surface consumes the scheduler already owned by this Host. */
export function registerScheduleScene(ctx: Context): void {
  ctx.inject(['tuiScenes'], sceneCtx => {
    const scenes = getHostSceneRuntime(sceneCtx.tuiScenes)
    if (scenes === undefined) return
    sceneCtx.effect(() => scenes.register({
      id: 'dsh-tui-schedules',
      component: ({ close, channel }) => {
        const service = sceneCtx.get('schedule')
        const compatible = typeof service?.catalog === 'function' && typeof service.view === 'function'
          && typeof service.history === 'function' && typeof service.edit === 'function'
        return React.createElement(SchedulesPanel, {
          service: compatible ? service : undefined,
          close,
          openSession: channel.resumeTo,
        })
      },
    }))
  })
}
