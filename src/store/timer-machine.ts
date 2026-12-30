import type { Config } from '@/config/config'

export type Phase = 'focus' | 'shortBreak' | 'longBreak'

/**
 * Time is derived from wall-clock timestamps rather than counted, so
 * throttled background tabs and sleeping laptops cannot make it drift.
 */
export interface TimerState {
  phase: Phase
  /** Current focus round, starting at 1. */
  round: number
  status: 'idle' | 'running' | 'paused'
  durationMs: number
  /** Time collected before the latest start. */
  collectedMs: number
  /** Timestamp of the latest start while running. */
  startedAt: number | null
}

/** Whole seconds, so that the clock starts on the time shown in the setup. */
export const phaseDuration = (phase: Phase, config: Config) =>
  Math.round(config[phase] * 60) * 1000

export const idleTimer = (phase: Phase, round: number, config: Config): TimerState => ({
  phase,
  round,
  status: 'idle',
  durationMs: phaseDuration(phase, config),
  collectedMs: 0,
  startedAt: null,
})

export function elapsedMs(timer: TimerState, now: number) {
  const current = timer.startedAt === null ? 0 : Math.max(0, now - timer.startedAt)
  return Math.min(timer.durationMs, timer.collectedMs + current)
}

export const startTimer = (timer: TimerState, now: number): TimerState =>
  timer.status === 'running' ? timer : { ...timer, status: 'running', startedAt: now }

export const pauseTimer = (timer: TimerState, now: number): TimerState =>
  timer.status !== 'running'
    ? timer
    : { ...timer, status: 'paused', collectedMs: elapsedMs(timer, now), startedAt: null }

/** Moves on to the next phase, running if the setup asks for it. */
export function advanceTimer(timer: TimerState, config: Config, now: number): TimerState {
  let next: TimerState
  if (timer.phase === 'focus') {
    const phase = timer.round >= config.rounds ? 'longBreak' : 'shortBreak'
    next = idleTimer(phase, timer.round, config)
  } else {
    const finished = timer.phase === 'longBreak' || timer.round >= config.rounds
    const round = finished ? 1 : timer.round + 1
    next = idleTimer('focus', round, config)
  }
  return config.autoStart ? startTimer(next, now) : next
}

/**
 * Goes back to the beginning of the current phase, or from there to the phase
 * before it, as far as the start of the first round.
 */
export function rewindTimer(timer: TimerState, config: Config): TimerState {
  const { phase, round, status } = timer
  if (status !== 'idle' || (phase === 'focus' && round === 1)) return idleTimer(phase, round, config)
  if (phase === 'focus') return idleTimer('shortBreak', round - 1, config)
  return idleTimer('focus', round, config)
}

/**
 * Rounds finished so far, with the current one as a fraction. Breaks do not
 * count, and the long break only comes after all rounds.
 */
export function roundsDone(timer: TimerState, now: number) {
  if (timer.phase === 'longBreak') return Infinity
  if (timer.phase === 'shortBreak') return timer.round
  return timer.round - 1 + elapsedMs(timer, now) / timer.durationMs
}

/** Time until the summit, breaks along the way included. */
export function journeyRemainingMs(timer: TimerState, now: number, config: Config) {
  if (timer.phase === 'longBreak') return 0
  const current = timer.durationMs - elapsedMs(timer, now)
  const focusAhead = Math.max(0, config.rounds - timer.round)
  const breaksAhead = timer.phase === 'focus' ? focusAhead : Math.max(0, focusAhead - 1)
  return (
    current +
    focusAhead * phaseDuration('focus', config) +
    breaksAhead * phaseDuration('shortBreak', config)
  )
}
