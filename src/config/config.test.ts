import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CONFIG,
  decodeConfig,
  encodeConfig,
  totalMinutes,
  type Config,
} from './config'

describe('config links', () => {
  it('survives a round trip, including awkward seeds', () => {
    const config: Config = {
      seed: 'Zürich & 100% = ? #1 🏔',
      biome: 'volcanic',
      focus: 50,
      shortBreak: 10,
      longBreak: 30,
      rounds: 3,
      autoStart: true,
    }
    expect(decodeConfig(`?${encodeConfig(config)}`)).toEqual(config)
  })

  it('returns null when the link carries no config', () => {
    expect(decodeConfig('')).toBeNull()
    expect(decodeConfig('?utm_source=mail')).toBeNull()
  })

  it('fills in what a partial link leaves out', () => {
    expect(decodeConfig('?seed=abc')).toEqual({ ...DEFAULT_CONFIG, seed: 'abc' })
  })

  it('repairs invalid values', () => {
    const config = decodeConfig(
      `?seed=%20%20&biome=moon&focus=99999&short=-4&long=abc&rounds=2.6&auto=yes`,
    )
    expect(config).toEqual({
      ...DEFAULT_CONFIG,
      focus: 180,
      shortBreak: 1,
      rounds: 3,
      autoStart: false,
    })
    expect(decodeConfig(`?seed=${'x'.repeat(500)}`)?.seed).toHaveLength(48)
  })
})

it('adds up all rounds and the breaks between them', () => {
  expect(totalMinutes(DEFAULT_CONFIG)).toBe(4 * 25 + 3 * 5)
  expect(totalMinutes({ ...DEFAULT_CONFIG, rounds: 1 })).toBe(25)
})
