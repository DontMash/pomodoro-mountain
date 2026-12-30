import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { encodeConfig } from '@/config/config'
import { useConfig } from './config'
import {
  advanceTimer,
  elapsedMs,
  idleTimer,
  pauseTimer,
  phaseDuration,
  rewindTimer,
  startTimer,
  type Phase,
  type TimerState,
} from './timer-machine'

interface TimerStore {
  timer: TimerState
  /** The setup this session belongs to, to recognise it after a reload. */
  link: string
  /** Clock for the interface, refreshed by `tick`. */
  now: number
  /** Set on arrival at the summit, until the celebration is over. */
  celebrating: boolean
  endCelebration: () => void
  toggle: () => void
  /** Back to the start of this phase or, from there, to the previous one. */
  back: () => void
  /** Goes back to where the trip begins. Returns a function that undoes it. */
  startOver: () => () => void
  skip: () => void
  /** Refreshes the clock. Returns the phase that just ended, if any. */
  tick: () => Phase | null
}

const { config: initialConfig } = useConfig.getState()

/** Ends a phase. Finishing the last round means reaching the summit. */
function arrive(timer: TimerState, now: number) {
  const next = advanceTimer(timer, useConfig.getState().config, now)
  return { timer: next, celebrating: next.phase === 'longBreak' }
}

/** The running session. Kept per tab, so a reload does not lose it. */
export const useTimer = create<TimerStore>()(
  persist(
    (set, get) => ({
      timer: idleTimer('focus', 1, initialConfig),
      link: encodeConfig(initialConfig),
      now: Date.now(),
      celebrating: false,
      endCelebration: () => set({ celebrating: false }),
      toggle: () => {
        const now = Date.now()
        const { timer } = get()
        const change = timer.status === 'running' ? pauseTimer : startTimer
        set({ now, timer: change(timer, now) })
      },
      back: () => {
        const { config } = useConfig.getState()
        set({ celebrating: false, timer: rewindTimer(get().timer, config) })
      },
      startOver: () => {
        const { timer } = get()
        set({
          celebrating: false,
          timer: idleTimer('focus', 1, useConfig.getState().config),
        })
        return () => set({ timer, now: Date.now() })
      },
      skip: () => {
        const now = Date.now()
        set({ now, ...arrive(get().timer, now) })
      },
      tick: () => {
        const now = Date.now()
        const { timer } = get()
        if (timer.status !== 'running' || elapsedMs(timer, now) < timer.durationMs) {
          set({ now })
          return null
        }
        set({ now, ...arrive(timer, now) })
        return timer.phase
      },
    }),
    {
      name: 'pomodoro-mountain/session',
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ timer, link }) => ({ timer, link }),
      merge: (persisted, current) => {
        const stored = persisted as Pick<TimerStore, 'timer' | 'link'> | undefined
        return stored?.link === current.link ? { ...current, ...stored } : current
      },
    },
  ),
)

// A phase in progress keeps its length. New durations apply from the next one.
useConfig.subscribe(({ config }) => {
  const { timer } = useTimer.getState()
  const round = Math.min(timer.round, config.rounds)
  const durationMs =
    timer.status === 'idle' ? phaseDuration(timer.phase, config) : timer.durationMs
  useTimer.setState({
    link: encodeConfig(config),
    timer: { ...timer, round, durationMs },
  })
})
