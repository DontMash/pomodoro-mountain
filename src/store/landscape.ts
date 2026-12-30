import { create } from 'zustand'
import type { BiomeId } from '@/terrain/biomes'
import type { Landscape, LandscapeRequest } from '@/terrain/landscape'
import { roundDistance } from '@/terrain/pace'
import { useConfig } from './config'

interface LandscapeStore {
  /** The landscape on screen. Null until the first one is ready. */
  landscape: Landscape | null
  /** The biome being prepared, while a new landscape is on its way. */
  pending: BiomeId | null
}

/** The generated landscape. It follows the setup. */
export const useLandscape = create<LandscapeStore>()(() => ({
  landscape: null,
  pending: useConfig.getState().config.biome,
}))

/** Time for the old terrain to sink into the mist before the new one shows. */
export const LEAVE_MS = 450

const worker = new Worker(new URL('../terrain/landscape.worker.ts', import.meta.url), {
  type: 'module',
})
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

let shown: LandscapeRequest | null = null
let working: LandscapeRequest | null = null
let leavingSince = 0
let workerFailed = false

const sameTerrain = (a: LandscapeRequest | null, b: LandscapeRequest | null) =>
  a?.seed === b?.seed && a?.biome === b?.biome
const same = (a: LandscapeRequest | null, b: LandscapeRequest | null) =>
  sameTerrain(a, b) && a?.rounds === b?.rounds && a?.distance === b?.distance

function request(): LandscapeRequest {
  const { seed, biome, rounds, focus } = useConfig.getState().config
  return { seed, biome, rounds, distance: roundDistance(focus, rounds) }
}

/** Starts work on what the setup asks for, one landscape at a time. */
function refresh() {
  const wanted = request()
  // The rounds and the focus time only change the route, so the terrain can stay.
  const leaving = !sameTerrain(wanted, shown)
  if (leaving && !useLandscape.getState().pending) leavingSince = performance.now()
  useLandscape.setState({ pending: leaving ? wanted.biome : null })
  if (same(wanted, shown)) return
  if (working) return
  working = wanted
  if (workerFailed) generateHere(wanted)
  else worker.postMessage(wanted)
}

/** Without a working worker, the page generates the landscape itself. */
function generateHere(wanted: LandscapeRequest) {
  void import('@/terrain/landscape').then(({ createLandscape }) =>
    receive(createLandscape(wanted)),
  )
}

function receive(landscape: Landscape) {
  const finished = working
  const { landscape: current, pending } = useLandscape.getState()
  const wait =
    current && pending && !reducedMotion.matches
      ? leavingSince + LEAVE_MS - performance.now()
      : 0
  setTimeout(() => {
    working = null
    // Skip a landscape that was replaced by a newer wish in the meantime.
    if (same(finished, request())) {
      shown = finished
      useLandscape.setState({ landscape, pending: null })
    } else {
      refresh()
    }
  }, Math.max(0, wait))
}

worker.addEventListener('message', ({ data }: MessageEvent<Landscape>) => receive(data))
worker.addEventListener('error', () => {
  if (workerFailed) return
  workerFailed = true
  if (working) generateHere(working)
})

refresh()
useConfig.subscribe(refresh)
