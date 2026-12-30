import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, totalMinutes } from '@/config/config'
import {
  advanceTimer,
  elapsedMs,
  idleTimer,
  pauseTimer,
  journeyRemainingMs,
  rewindTimer,
  roundsDone,
  startTimer,
} from './timer-machine'

const config = { ...DEFAULT_CONFIG, focus: 10, shortBreak: 2, longBreak: 5, rounds: 2 }
const MINUTE = 60_000

describe('timer', () => {
  it('ignores paused time', () => {
    let timer = startTimer(idleTimer('focus', 1, config), 0)
    timer = pauseTimer(timer, 3 * MINUTE)
    expect(elapsedMs(timer, 60 * MINUTE)).toBe(3 * MINUTE)
    timer = startTimer(timer, 60 * MINUTE)
    expect(elapsedMs(timer, 62 * MINUTE)).toBe(5 * MINUTE)
  })

  it('does not run backwards when the clock is set back', () => {
    const timer = startTimer(idleTimer('focus', 1, config), 1000)
    expect(elapsedMs(timer, 0)).toBe(0)
  })

  it('cycles through rounds and ends with a long break', () => {
    const seen = []
    let timer = idleTimer('focus', 1, config)
    for (let i = 0; i < 5; i++) {
      seen.push(`${timer.phase} ${timer.round}`)
      timer = advanceTimer(timer, config, 0)
    }
    expect(seen).toEqual(['focus 1', 'shortBreak 1', 'focus 2', 'longBreak 2', 'focus 1'])
  })

  it('goes back phase by phase, first to the beginning of the current one', () => {
    const rounds = { ...config, rounds: 3 }
    const seen = []
    let timer = startTimer(idleTimer('longBreak', 3, rounds), 0)
    for (let i = 0; i < 8; i++) {
      timer = rewindTimer(timer, rounds)
      expect(timer).toMatchObject({ status: 'idle', collectedMs: 0 })
      seen.push(`${timer.phase} ${timer.round}`)
    }
    expect(seen).toEqual([
      'longBreak 3', 'focus 3', 'shortBreak 2', 'focus 2', 'shortBreak 1', 'focus 1', 'focus 1', 'focus 1',
    ])
  })

  it('counts finished rounds and rests during breaks', () => {
    const rounds = { ...config, rounds: 4 }
    const seen: [string, number, number][] = []
    let timer = idleTimer('focus', 1, rounds)
    for (let i = 0; i < 8; i++) {
      const running = startTimer(timer, 0)
      seen.push([
        `${timer.phase} ${timer.round}`,
        roundsDone(running, 0),
        roundsDone(running, 500 * MINUTE),
      ])
      timer = advanceTimer(timer, rounds, 0)
    }
    expect(seen).toEqual([
      ['focus 1', 0, 1],
      ['shortBreak 1', 1, 1],
      ['focus 2', 1, 2],
      ['shortBreak 2', 2, 2],
      ['focus 3', 2, 3],
      ['shortBreak 3', 3, 3],
      ['focus 4', 3, 4],
      ['longBreak 4', Infinity, Infinity],
    ])
    expect(roundsDone(startTimer(idleTimer('focus', 2, rounds), 0), 5 * MINUTE)).toBe(1.5)
  })

  it('counts down the whole journey, breaks included', () => {
    const rounds = { ...config, rounds: 3 }
    const at = (phase: 'focus' | 'shortBreak' | 'longBreak', round: number, minutes: number) =>
      journeyRemainingMs(startTimer(idleTimer(phase, round, rounds), 0), minutes * MINUTE, rounds) /
      MINUTE
    expect(at('focus', 1, 0)).toBe(totalMinutes(rounds))
    expect(at('focus', 1, 4)).toBe(30)
    expect(at('shortBreak', 1, 0)).toBe(24)
    expect(at('focus', 3, 9)).toBe(1)
    expect(at('longBreak', 3, 0)).toBe(0)
  })

  it('recovers when the rounds are reduced during a break', () => {
    const timer = idleTimer('shortBreak', 3, { ...config, rounds: 4 })
    expect(advanceTimer(timer, config, 0)).toMatchObject({ phase: 'focus', round: 1 })
  })

  it('only runs on by itself when asked to', () => {
    const timer = idleTimer('focus', 1, config)
    expect(advanceTimer(timer, config, 5).status).toBe('idle')
    expect(advanceTimer(timer, { ...config, autoStart: true }, 5)).toMatchObject({
      status: 'running',
      startedAt: 5,
    })
  })
})
