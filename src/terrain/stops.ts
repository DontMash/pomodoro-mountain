import type { StopKind } from './biomes'
import { azimuthAt, type CameraRail } from './camera-rail'
import { CELL, GRID, HALF, WATER_LEVEL, gridToWorld, sampleHeight } from './heightfield'
import type { Waypoint } from './itinerary'
import { gridIndex } from './light'
import { angleDelta, clamp, lerp, smoothstep } from './math'
import type { Spot } from './path-search'
import { createRng, type Rng } from './rng'
import type { Rivers } from './rivers'
import { ROUTE_REACH, type RouteField, type Track } from './route'

/** A point of interest beside the route, where one of the breaks takes place. */
export interface Stop {
  kind: StopKind
  /** Position along the route, 0 to 1. */
  progress: number
  x: number
  y: number
  z: number
  /** Rotation around the vertical axis, in radians. */
  turn: number
}

/** A place for a stop beside the route. */
export interface Site extends Spot {
  /** Index of the waypoint it belongs to. */
  waypoint: number
  turn: number
  /** The point on the route beside it. */
  beside: Spot
}

/** A site with the height that it shares with the route beside it. */
export interface LevelSite extends Site {
  level: number
}

/** Radius of the ground a stop occupies, in world units. */
export const STOP_RADIUS = 1.5
const DIRECTIONS = 24
const DISTANCES = [2.8, 3.2, 3.7]

/** Deals from a shuffled deck, which is reshuffled whenever it runs out. */
export function dealKinds<T>(rng: Rng, kinds: readonly T[], count: number): T[] {
  const dealt: T[] = []
  while (dealt.length < count) {
    const deck = [...kinds]
    for (let i = deck.length - 1; i > 0; i--) {
      const j = rng.int(0, i)
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
    }
    // Two decks may meet with the same card.
    if (deck[0] === dealt.at(-1)) deck.push(deck.shift()!)
    dealt.push(...deck)
  }
  return dealt.slice(0, count)
}

export interface Surroundings {
  heights: Float32Array
  shore: Float32Array
  rivers: Rivers
  routeField: RouteField
  cameraRail: CameraRail
}

/** Finds a place beside the route for every stop on the way. */
export function findSites(around: Surroundings, track: Track, waypoints: Waypoint[]): Site[] {
  const sites: Site[] = []
  waypoints.forEach(({ kind }, waypoint) => {
    if (kind !== 'stop') return
    const mark = track.marks[waypoint]
    const [x, z] = track.points[mark]
    const camera = azimuthAt(around.cameraRail, mark / (track.points.length - 1))
    sites.push({ waypoint, beside: { x, z }, ...findSpot(around, { x, z }, camera, sites) })
  })
  return sites
}

/** Lowest and highest ground at a stop and at the route beside it. */
function extent(heights: Float32Array, stop: Spot, beside: Spot) {
  let high = -Infinity
  let low = Infinity
  for (const [{ x, z }, radius] of [[stop, STOP_RADIUS * 0.9], [beside, 0.7]] as const) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      const h = sampleHeight(heights, x + Math.cos(a) * radius, z + Math.sin(a) * radius)
      high = Math.max(high, h)
      low = Math.min(low, h)
    }
  }
  return { low, high }
}

/** Fits the sites to the ground, halfway up, where levelling takes as much as it adds. */
export const fitSites = (heights: Float32Array, sites: Site[]): LevelSite[] =>
  sites.map((site) => {
    const { low, high } = extent(heights, site, site.beside)
    return { ...site, level: Math.max(0.4, (high + low) / 2) }
  })

function findSpot(
  { heights, shore, rivers, routeField }: Surroundings,
  here: Spot,
  camera: number,
  others: Site[],
) {
  let best = { x: here.x, z: here.z, turn: 0 }
  let lowest = Infinity
  for (const distance of DISTANCES) {
    for (let d = 0; d < DIRECTIONS; d++) {
      const angle = (d / DIRECTIONS) * Math.PI * 2
      const x = here.x + Math.cos(angle) * distance
      const z = here.z + Math.sin(angle) * distance
      const index = gridIndex(x, z)
      const { low, high } = extent(heights, { x, z }, here)
      const crowded = others.some((o) => Math.hypot(o.x - x, o.z - z) < STOP_RADIUS * 3)
      const cost =
        (high - low) * 1.6 +
        (distance - DISTANCES[0]) * 0.6 +
        // In front of the trail a stop would cover it. Beside or behind is fine.
        Math.max(0, Math.cos(angleDelta(angle, camera)) + 0.15) * 4 +
        Math.max(0, 2.5 - routeField.distance[index]) * 14 +
        // The timer sits in the lower left, so the right side is easier to see.
        Math.max(0, Math.sin(angleDelta(camera, angle))) * 0.5 +
        Math.max(0, 2.2 - rivers.gap[index]) * 20 +
        (low < 0.15 || shore[index] > -STOP_RADIUS ? 40 : 0) +
        (crowded ? 25 : 0)
      if (cost < lowest) {
        lowest = cost
        // Models face +z. Turn that side towards the camera, slightly angled.
        const turn = Math.PI / 2 - camera + (d % 2 ? 0.4 : -0.4)
        best = { x, z, turn }
      }
    }
  }
  return best
}

/**
 * Levels the ground from the route to each stop, with slopes around it. The
 * route itself rests on its own bench, which stays as it is.
 */
export function levelSites(
  heights: Float32Array,
  { gap }: Rivers,
  routeField: RouteField,
  sites: LevelSite[],
) {
  for (const site of sites) {
    const { level, beside } = site
    const cells = Math.ceil((ROUTE_REACH * 2) / CELL)
    const cx = Math.round((beside.x + HALF) / CELL)
    const cz = Math.round((beside.z + HALF) / CELL)
    for (let iz = Math.max(0, cz - cells); iz <= Math.min(GRID - 1, cz + cells); iz++) {
      for (let ix = Math.max(0, cx - cells); ix <= Math.min(GRID - 1, cx + cells); ix++) {
        const i = iz * GRID + ix
        if (heights[i] <= WATER_LEVEL) continue
        const x = gridToWorld(ix)
        const z = gridToWorld(iz)
        const d = distanceToSite(site, x, z)
        const reach = Math.min(3.4, 0.6 + 0.9 * Math.abs(heights[i] - level))
        if (d >= reach) continue
        // Where two sites meet, the closer one decides.
        if (sites.some((other) => other !== site && distanceToSite(other, x, z) < d)) continue
        const firm = smoothstep(0, 0.5, gap[i]) * smoothstep(0.6, 1.1, routeField.distance[i])
        heights[i] = lerp(heights[i], level, smoothstep(reach, 0, d) * firm)
      }
    }
  }
}

/** Distance to the level ground of a site, which narrows towards the route. */
function distanceToSite({ x, z, beside }: Site, px: number, pz: number) {
  const dx = x - beside.x
  const dz = z - beside.z
  const ox = px - beside.x
  const oz = pz - beside.z
  const t = clamp((ox * dx + oz * dz) / (dx * dx + dz * dz), 0, 1)
  return Math.hypot(ox - dx * t, oz - dz * t) - lerp(1, STOP_RADIUS * 1.15, t)
}

/** Turns the sites into stops, each different in kind from its neighbours. */
export function placeStops(
  seed: string,
  kinds: readonly StopKind[],
  sites: LevelSite[],
  rounds: number[],
): Stop[] {
  const dealt = dealKinds(createRng(seed, 'stops'), kinds, sites.length)
  return sites.map(({ x, z, level, turn }, i) => ({
    kind: dealt[i],
    progress: rounds[i + 1],
    x,
    y: level,
    z,
    turn,
  }))
}
