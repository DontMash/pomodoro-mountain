import { useEffect } from 'react'
import { formatClock, formatHours, formatMetres } from '@/lib/format'
import { useConfig } from '@/store/config'
import { useTimer } from '@/store/timer'
import { elapsedMs, journeyRemainingMs, roundsDone } from '@/store/timer-machine'
import { STOP_LABELS } from '@/terrain/biomes'
import { pointOnRoute, routeProgress } from '@/terrain/route'
import type { Stop } from '@/terrain/stops'
import { toMetres, type World } from '@/terrain/world'

export interface Presence {
  /** What is happening, e.g. "Hiking to Falkenhorn". */
  activity: string
  /** Which part of the session, e.g. "Focus, round 2 of 4". */
  session: string
  /** Where on the route, e.g. "1,204 m, next stop: chapel". */
  position: string
  /** Time until the summit, e.g. "1h 20m left". Empty once there. */
  remaining: string
  /** Remaining time of the current phase as a clock. */
  clock: string
  /** Position along the route, 0 to 1. */
  progress: number
}

/** Describes the session in terms of the journey through the terrain. */
export function usePresence(world: World): Presence {
  const timer = useTimer((state) => state.timer)
  const now = useTimer((state) => state.now)
  const config = useConfig((state) => state.config)

  const progress = routeProgress(world.route, roundsDone(timer, now))
  const metres = toMetres(world, pointOnRoute(world.route, progress, { x: 0, y: 0, z: 0 }).y)
  const { peak, summitMetres } = world
  const { phase, round, status } = timer
  const label = (stop: Stop | undefined) => stop && STOP_LABELS[stop.kind]
  // Stops are numbered by the round that ends there.
  const last = label(world.stops[round - 2])
  const next = label(world.stops[round - 1])

  let activity: string
  if (phase === 'longBreak') activity = `On top of ${peak}`
  else if (phase === 'shortBreak') {
    activity = `${status === 'running' ? 'Resting' : 'Arrived'} at the ${next ?? 'summit'}`
  } else if (status === 'running') activity = `Hiking to ${peak}`
  else if (status === 'paused') activity = `Paused below ${peak}`
  else activity = last ? `Ready to leave the ${last}` : `Ready for ${peak}`

  let position = formatMetres(metres)
  if (phase === 'longBreak') position = `Summit, ${formatMetres(summitMetres)}`
  else if (phase === 'shortBreak') position += ` of ${formatMetres(summitMetres)}`
  else position += `, next stop: ${next ?? 'summit'}`

  const name = { focus: 'Focus', shortBreak: 'Short break', longBreak: 'Long break' }[phase]
  const minutesLeft = Math.ceil(journeyRemainingMs(timer, now, config) / 60_000)
  return {
    activity,
    position,
    session: `${name}, round ${round} of ${config.rounds}`,
    remaining: phase === 'longBreak' ? '' : `${formatHours(minutesLeft)} left`,
    clock: formatClock(timer.durationMs - elapsedMs(timer, now)),
    progress,
  }
}

/** Carries the presence into the browser tab: its title and its icon. */
export function useTabPresence(world: World, { activity, clock, progress }: Presence) {
  const idle = useTimer((state) => state.timer.status === 'idle')

  useEffect(() => {
    document.title = idle ? 'Pomodoro Mountain' : `${clock} ${activity}`
  }, [idle, activity, clock])

  const step = Math.round(progress * 40) / 40
  useEffect(() => {
    const { path, skyTop, steep } = world.biome.scene
    const line = 'M5 27 L12 24 L9 19 L17 15 L16 7'
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
      `<rect width="32" height="32" rx="6" fill="${skyTop}"/>` +
      `<path d="M1 30 L16 6 L31 30 Z" fill="${steep}"/>` +
      `<path d="${line}" fill="none" stroke="${path}" stroke-width="4" ` +
      `stroke-linejoin="round" pathLength="1" stroke-dasharray="${step} 1"/></svg>`
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (icon) icon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
  }, [world, step])
}
