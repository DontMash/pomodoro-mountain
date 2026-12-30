import { BIOME_IDS, type BiomeId } from '@/terrain/biomes'
import { clamp } from '@/terrain/math'

/** Everything a shared link carries. */
export interface Config {
  seed: string
  biome: BiomeId
  /** Durations in minutes. */
  focus: number
  shortBreak: number
  longBreak: number
  /** Focus phases on the way to the summit. The long break follows there. */
  rounds: number
  /** Start the next phase without waiting for a click. */
  autoStart: boolean
}

export type NumericSetting = 'focus' | 'shortBreak' | 'longBreak' | 'rounds'

export const LIMITS: Record<NumericSetting, { min: number; max: number }> = {
  focus: { min: 1, max: 180 },
  shortBreak: { min: 1, max: 60 },
  longBreak: { min: 1, max: 120 },
  rounds: { min: 1, max: 12 },
}

/** Minutes from the shore to the summit, short breaks included. */
export const totalMinutes = ({ focus, shortBreak, rounds }: Config) =>
  rounds * focus + (rounds - 1) * shortBreak

export const MAX_SEED_LENGTH = 48

export const DEFAULT_CONFIG: Config = {
  seed: 'first-light',
  biome: 'alpine',
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
  rounds: 4,
  autoStart: false,
}

const PARAMS = {
  seed: 'seed',
  biome: 'biome',
  focus: 'focus',
  shortBreak: 'short',
  longBreak: 'long',
  rounds: 'rounds',
  autoStart: 'auto',
} as const satisfies Record<keyof Config, string>

const NUMERIC = Object.keys(LIMITS) as NumericSetting[]

export const normalizeSeed = (seed: string) =>
  seed.trim().replace(/\s+/g, ' ').slice(0, MAX_SEED_LENGTH).trim()

/** Replaces anything missing or out of range with a usable value. */
export function sanitizeConfig(input: { [K in keyof Config]?: unknown }): Config {
  const config = { ...DEFAULT_CONFIG }
  if (typeof input.seed === 'string') config.seed = normalizeSeed(input.seed) || config.seed
  if (BIOME_IDS.includes(input.biome as BiomeId)) config.biome = input.biome as BiomeId
  if (typeof input.autoStart === 'boolean') config.autoStart = input.autoStart
  for (const key of NUMERIC) {
    const value = input[key]
    if (typeof value === 'number' && Number.isFinite(value)) {
      config[key] = clamp(Math.round(value), LIMITS[key].min, LIMITS[key].max)
    }
  }
  return config
}

export function encodeConfig(config: Config): string {
  const params = new URLSearchParams()
  params.set(PARAMS.seed, config.seed)
  params.set(PARAMS.biome, config.biome)
  for (const key of NUMERIC) params.set(PARAMS[key], String(config[key]))
  params.set(PARAMS.autoStart, config.autoStart ? '1' : '0')
  return params.toString()
}

/** Reads a config from a query string, or null if it does not carry one. */
export function decodeConfig(search: string): Config | null {
  const params = new URLSearchParams(search)
  const carriesConfig = Object.values(PARAMS).some((name) => params.has(name))
  if (!carriesConfig) return null

  const number = (name: string) => {
    const value = params.get(name)
    return value ? Number(value) : undefined
  }
  return sanitizeConfig({
    seed: params.get(PARAMS.seed) ?? undefined,
    biome: params.get(PARAMS.biome) ?? undefined,
    focus: number(PARAMS.focus),
    shortBreak: number(PARAMS.shortBreak),
    longBreak: number(PARAMS.longBreak),
    rounds: number(PARAMS.rounds),
    autoStart: params.get(PARAMS.autoStart) === '1',
  })
}

export const shareUrl = (config: Config) =>
  `${location.origin}${location.pathname}?${encodeConfig(config)}`
