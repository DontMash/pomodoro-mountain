import { useEffect } from 'react'
import { notify, playChime, unlockSound } from '@/lib/alerts'
import { useLibrary } from '@/store/library'
import { useTimer } from '@/store/timer'
import { STOP_LABELS } from '@/terrain/biomes'
import type { World } from '@/terrain/world'

/** Keeps the timer going, and announces the end of each phase. */
export function useTimerEngine(world: World) {
  const running = useTimer((state) => state.timer.status === 'running')

  useEffect(() => {
    addEventListener('pointerdown', unlockSound, { once: true })
    addEventListener('keydown', unlockSound, { once: true })
    return () => {
      removeEventListener('pointerdown', unlockSound)
      removeEventListener('keydown', unlockSound)
    }
  }, [])

  useEffect(() => {
    if (!running) return
    const onTick = () => {
      const finished = useTimer.getState().tick()
      if (!finished) return
      const { sound, notifications } = useLibrary.getState()
      if (sound) playChime(finished)
      if (!notifications) return
      const { phase, round } = useTimer.getState().timer
      const stop = world.stops[round - 1]
      if (finished !== 'focus') notify('Break is over', `${world.peak} is waiting.`)
      else if (phase === 'longBreak') notify(`You reached ${world.peak}`, 'Enjoy the long break.')
      else if (stop) notify(`You reached the ${STOP_LABELS[stop.kind]}`, 'Time for a short break.')
    }
    onTick()
    const ticker = new Worker(new URL('../lib/ticker.worker.ts', import.meta.url), {
      type: 'module',
    })
    ticker.onmessage = onTick
    return () => ticker.terminate()
  }, [running, world])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return
      const target = event.target as HTMLElement
      const controls = 'button, input, a, [role="slider"], [role="switch"], [role="alertdialog"]'
      if (target.closest(controls)) return
      event.preventDefault()
      useTimer.getState().toggle()
    }
    addEventListener('keydown', onKeyDown)
    return () => removeEventListener('keydown', onKeyDown)
  }, [])
}
