import React from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ScheduleService } from '@deepseek-ai/dsh-schedule'
import { SchedulesPanel } from '../components/SchedulesPanel.js'
import { desktopScheduleClient } from './schedule-connection/client.js'
import { getHostSceneRuntime } from './scenes.js'

export type ScheduleDirectory = Pick<ScheduleService, 'catalog' | 'view' | 'history' | 'edit' | 'create' | 'run'>
  & Partial<Pick<ScheduleService, 'deleteInactive'>>
export type SubscribeSchedules = (listener: (connected?: boolean) => void) => () => void

/** The terminal surface consumes the scheduler already owned by this Host. */
export function registerScheduleScene(ctx: Context): void {
  const socketPath = process.env.DSH_TUI_SCHEDULE_SOCKET
  const desktop = socketPath === undefined ? undefined : desktopScheduleClient(socketPath)
  ctx.inject(['tuiScenes'], sceneCtx => {
    const scenes = getHostSceneRuntime(sceneCtx.tuiScenes)
    if (scenes === undefined) return
    const subscribe: SubscribeSchedules = desktop?.subscribe ?? (listener => sceneCtx.on('schedule/changed', listener))
    sceneCtx.effect(() => scenes.register({
      id: 'dsh-tui-schedules',
      component: ({ close, channel }) => {
        const service = sceneCtx.get('schedule')
        const compatible = typeof service?.catalog === 'function' && typeof service.view === 'function'
          && typeof service.history === 'function' && typeof service.edit === 'function'
          && typeof service.create === 'function' && typeof service.run === 'function'
        return React.createElement(SchedulesPanel, {
          service: desktop ?? (compatible ? service : undefined),
          subscribe,
          listWorkspaces: channel.listWorkspaceRegistry,
          close,
          openSession: channel.resumeTo,
          previewSession: channel.previewSession,
        })
      },
    }))
  })
}
