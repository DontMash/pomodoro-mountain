import {
  CELL,
  GRID,
  HALF,
  WATER_LEVEL,
  gridToWorld,
  sampleHeight,
} from './heightfield'
import type { Waypoint } from './itinerary'
import { gridIndex } from './light'
import { clamp, lerp, smoothstep } from './math'
import { atNodes, explore, toNode, toSpot, trace, type Spot } from './path-search'
import { resample, smooth, space, type Point } from './polyline'
import { HEADWATERS, type Rivers } from './rivers'

/** Points along the finished route, evenly spaced by arc length. */
export const ROUTE_SAMPLES = 800
/** Beyond this distance the route no longer influences the terrain. */
export const ROUTE_REACH = 5

export interface Route {
  /** xyz triplets, `ROUTE_SAMPLES` points. */
  points: Float32Array
  /** Length in world units. */
  length: number
  /** Positions (0 to 1) where rounds begin and end: 0, every stop, and 1. */
  rounds: number[]
  bridges: Bridge[]
}

export interface Bridge {
  /** Where the route enters and leaves the bridge, 0 to 1. */
  start: number
  end: number
  /** Height of the water below the middle. */
  water: number
}

/** Steeper than this and a traverse beats going straight up. */
const CRITICAL_GRADE = 0.3
/** Keeps the route from tracing the waterline. */
export const BEACH_COST = 1.5
/** Distance the route keeps from its own earlier stretches. */
const APART = 3.4
/** Spacing of the points while the route is being shaped. */
const STEP = 0.2
/** Straight and level run-up on both sides of a bridge. */
const APPROACH = 1.2
/** Steepest slope of the finished route, as far as the terrain allows. */
const MAX_GRADE = 1.3
/** Samples over which a lifted part returns to the original height. */
const LIFT_RAMP = 8
/** Half the length of the level stretch beside a stop. */
export const LEVEL_REACH = 1.9

/** The route from above, before it has any height. */
export interface Track {
  /** Each with x, z, and the number of waypoints passed, as a fraction. */
  points: Point[]
  /** Index into `points` for every waypoint. */
  marks: number[]
  bridges: { from: number; to: number; river: number; point: number }[]
}

/** A stretch of the way: over land, or straight across a river. */
interface Stretch {
  points: Point[]
  crossing?: { river: number; point: number }
}

/** Finds natural-looking ways between the waypoints, with straight bridges. */
export function createTrack(
  heights: Float32Array,
  rivers: Rivers,
  waypoints: Waypoint[],
): Track {
  const points: Point[] = []
  const bridges: Track['bridges'] = []
  for (const { points: way, crossing } of findWay(heights, rivers, waypoints)) {
    if (crossing) {
      const from = points.length
      points.push(...space(way, STEP, 2))
      bridges.push({ ...crossing, from, to: points.length - 1 })
    } else {
      // Spacing the points anew takes the cusps out of hairpin bends.
      let rounded = space(way, STEP, 2)
      for (let pass = 0; pass < 5; pass++) {
        rounded = smooth(rounded, 8)
        // Going around a source must not become a way across it.
        avoidBanks(rounded, rivers, () => false)
      }
      const open = cutSpurs(space(rounded, STEP, 2))
      points.push(...space(smooth(open, 24), STEP, 2))
    }
  }
  const onBridge = (i: number) => bridges.some(({ from, to }) => i >= from && i <= to)
  let track = smooth(points, 10, onBridge)
  for (let pass = 0; pass < 6; pass++) {
    avoidBanks(track, rivers, onBridge)
    track = smooth(track, 2, onBridge)
  }

  const marks = waypoints.map((_, w) => {
    const passed = track.findIndex(([, , count]) => count >= w)
    return w === waypoints.length - 1 ? track.length - 1 : passed
  })
  return { points: track, marks, bridges }
}

/** Leaves out short stretches that lead away and straight back again. */
function cutSpurs(points: Point[]) {
  const [least, most] = [Math.round(1 / STEP), Math.round(7 / STEP)]
  const kept: Point[] = []
  for (let i = 0; i < points.length; i++) {
    kept.push(points[i])
    const [x, z] = points[i]
    for (let j = Math.min(points.length - 1, i + most); j > i + least; j--) {
      if (Math.hypot(points[j][0] - x, points[j][1] - z) > 0.8) continue
      i = j - 1
      break
    }
  }
  return kept
}

/** How close the way comes to its own earlier stretches. */
export function clearance({ points }: Track) {
  const stride = 4
  const apart = Math.ceil(6 / STEP)
  let nearest = Infinity
  for (let i = 0; i < points.length; i += stride) {
    for (let j = i + apart; j < points.length; j += stride) {
      const dx = points[i][0] - points[j][0]
      const dz = points[i][1] - points[j][1]
      nearest = Math.min(nearest, dx * dx + dz * dz)
    }
  }
  return Math.sqrt(nearest)
}

/**
 * Whether the way steps into a river, or onto its bank, without a bridge. Shaping
 * the way may leave neighbouring points on opposite banks, so this also looks
 * halfway between them.
 */
export const fords = ({ points, bridges }: Track, { gap }: Rivers) =>
  points.some(([x, z], i) => {
    if (bridges.some(({ from, to }) => i >= from && i <= to)) return false
    const [nextX, nextZ] = points[i + 1] ?? points[i]
    const halfway = sampleHeight(gap, (x + nextX) / 2, (z + nextZ) / 2)
    return Math.min(sampleHeight(gap, x, z), halfway) < 0.1
  })

/** Distance walked in every round. */
export function roundLengths({ marks }: Track, waypoints: Waypoint[]) {
  const ends = marks.filter((_, w) => waypoints[w].kind !== 'passing')
  return ends.slice(1).map((mark, i) => (mark - ends[i]) * STEP)
}

/** Cheapest walk through all waypoints on the search grid. */
function findWay(heights: Float32Array, rivers: Rivers, waypoints: Waypoint[]) {
  const ground = atNodes(heights)
  const gaps = atNodes(rivers.gap)
  /** Too close to the source for a bridge, so the way leads around it. */
  const barred = gaps.map((gap, id) => {
    const vertex = gridIndex(toSpot(id).x, toSpot(id).z)
    return gap < 0 && rivers.nearestPoint[vertex] < HEADWATERS ? 1 : 0
  })
  const crowding = new Float32Array(ground.length)
  /** Raises the cost around a place that others should keep away from. */
  const occupy = ([x, z]: Point) => {
    const cells = Math.ceil(APART / (CELL * 2))
    for (let dz = -cells; dz <= cells; dz++) {
      for (let dx = -cells; dx <= cells; dx++) {
        const node = toNode({ x: x + dx * CELL * 2, z: z + dz * CELL * 2 })
        const at = toSpot(node)
        const d = Math.hypot(at.x - x, at.z - z)
        crowding[node] = Math.max(crowding[node], 9 * smoothstep(APART, APART * 0.4, d))
      }
    }
  }
  const step = (from: number, to: number, run: number) => {
    const h = ground[from]
    const nh = ground[to]
    if (barred[to]) return run * 200
    // Costly, because one bridge is enough and river beds make easy ramps.
    if (gaps[to] < 0) return run * 16
    if (nh <= WATER_LEVEL) return run * 40
    const grade = gaps[from] < 0 ? 0 : (nh - h) / run / CRITICAL_GRADE
    const edge = gaps[to] < 1.2 ? 2.5 : 0
    const beach = nh < 0.5 ? BEACH_COST - 1 : 0
    return run * (1 + grade * grade + edge + beach + crowding[to])
  }

  const stretches: Stretch[] = [{ points: [[waypoints[0].x, waypoints[0].z, 0]] }]
  const here = () => stretches[stretches.length - 1].points.at(-1)!
  const cross = (at: Spot, towards: Spot, count: number) => {
    const { from, to, approach, exit, crossing } = planBridge(rivers, at, towards)
    walk(approach, count, 1)
    here()[2] = count
    const tag = ([x, z]: Point) => [x, z, count]
    stretches[stretches.length - 1].points.push(tag(from.back))
    stretches.push({ points: [tag(from.end), tag(to.end)], crossing })
    stretches.push({ points: [tag(to.back), tag([exit.x, exit.z])] })
  }
  /** Walks on to `goal`. Whatever river is in the way gets a bridge. */
  const walk = (goal: Spot, count: number, depth = 0) => {
    const [x, z, before] = here()
    const node = toNode(goal)
    const nodes = trace(explore([toNode({ x, z })], step, node), node)
    const enter = nodes.findIndex((id) => gaps[id] < 0)
    if (enter > 0 && enter < nodes.length - 1 && depth < 3) {
      let leave = enter
      while (leave < nodes.length - 1 && gaps[nodes[leave]] < 0) leave++
      const a = toSpot(nodes[enter - 1])
      const b = toSpot(nodes[leave])
      const middle = toSpot(nodes[(enter + leave) >> 1])
      cross(middle, { x: b.x - a.x, z: b.z - a.z }, lerp(before, count, enter / nodes.length))
      walk(goal, count, depth + 1)
      return
    }
    nodes.slice(1, -1).forEach((id, i) => {
      const spot = toSpot(id)
      const share = (i + 1) / (nodes.length - 1)
      stretches[stretches.length - 1].points.push([spot.x, spot.z, lerp(before, count, share)])
    })
    stretches[stretches.length - 1].points.push([goal.x, goal.z, count])
  }

  let settled = 0
  for (let w = 1; w < waypoints.length; w++) {
    const { crossings } = waypoints[w]
    const from = waypoints[w - 1]
    const towards = { x: waypoints[w].x - from.x, z: waypoints[w].z - from.z }
    crossings.forEach((at, i) => cross(at, towards, w - 1 + (i + 1) / (crossings.length + 1)))
    walk(waypoints[w], w)

    // The next leg may leave from here, but keeps away from the way so far.
    const way = stretches.flatMap(({ points }) => points)
    const [endX, endZ] = here()
    for (; settled < way.length; settled++) {
      const [x, z] = way[settled]
      if (Math.hypot(x - endX, z - endZ) < APART) break
      occupy(way[settled])
    }
  }
  return stretches
}

/** Fits a straight bridge over the river nearest to `at`. */
function planBridge({ list, gap, nearest, nearestPoint }: Rivers, at: Spot, towards: Spot) {
  const vertex = gridIndex(at.x, at.z)
  const river = nearest[vertex]
  const { points } = list[river]
  const last = points.length / 3 - 4
  const point = clamp(nearestPoint[vertex], Math.min(HEADWATERS, last), last)
  const x = points[point * 3]
  const z = points[point * 3 + 2]

  // Straight across, turned a little towards where the route is heading.
  const flowX = points[(point + 3) * 3] - points[(point - 3) * 3]
  const flowZ = points[(point + 3) * 3 + 2] - points[(point - 3) * 3 + 2]
  const flow = Math.hypot(flowX, flowZ) || 1
  const run = Math.hypot(towards.x, towards.z) || 1
  const facing = Math.sign(towards.z * flowX - towards.x * flowZ) || 1
  let dx = (-flowZ / flow) * facing + (towards.x / run) * 0.25
  let dz = (flowX / flow) * facing + (towards.z / run) * 0.25
  const size = Math.hypot(dx, dz)
  dx /= size
  dz /= size

  const place = (d: number): Point => [x + dx * d, z + dz * d]
  /** Distance to firm ground on one side. */
  const reach = (sign: number) => {
    let d = 0.3
    while (d < 6 && sampleHeight(gap, x + dx * d * sign, z + dz * d * sign) < 0.15) d += 0.1
    return d * sign
  }
  const a = reach(-1)
  const b = reach(1)
  const [approachX, approachZ] = place(a - APPROACH)
  const [exitX, exitZ] = place(b + APPROACH)
  return {
    crossing: { river, point },
    from: { back: place(a - STEP), end: place(a) },
    to: { back: place(b + STEP), end: place(b) },
    approach: { x: approachX, z: approachZ },
    exit: { x: exitX, z: exitZ },
  }
}

/** Moves points that ended up on the bank of a river back onto firm ground. */
function avoidBanks(track: Point[], { gap }: Rivers, fixed: (i: number) => boolean) {
  const room = 0.45
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < track.length - 1; i++) {
      if (fixed(i)) continue
      const [x, z] = track[i]
      const missing = room - sampleHeight(gap, x, z)
      if (missing <= 0) continue
      const gx = sampleHeight(gap, x + CELL, z) - sampleHeight(gap, x - CELL, z)
      const gz = sampleHeight(gap, x, z + CELL) - sampleHeight(gap, x, z - CELL)
      const length = Math.hypot(gx, gz) || 1
      track[i] = [
        x + (gx / length) * missing * 0.7,
        z + (gz / length) * missing * 0.7,
        track[i][2],
      ]
    }
  }
}

/** Gives the track its height, level at every stop and straight on bridges. */
export function createRoute(
  heights: Float32Array,
  { list }: Rivers,
  track: Track,
  waypoints: Waypoint[],
  levels: Map<number, number>,
): Route {
  const { points, marks, bridges } = track
  const fixed = new Uint8Array(points.length)
  const y = points.map(([x, z]) => Math.max(sampleHeight(heights, x, z), WATER_LEVEL))

  for (const [w, level] of levels) {
    const reach = Math.round(LEVEL_REACH / STEP)
    for (let i = marks[w] - reach; i <= marks[w] + reach; i++) {
      if (i <= 0 || i >= y.length - 1) continue
      y[i] = level
      fixed[i] = 1
    }
  }
  const waters = bridges.map(({ from, to, river, point }) => {
    const water = list[river].points[point * 3 + 1]
    const a = Math.max(y[from], water + 0.6)
    const b = Math.max(y[to], water + 0.6)
    const arch = Math.min(0.45, (to - from) * STEP * 0.1)
    for (let i = from; i <= to; i++) {
      const t = (i - from) / (to - from)
      y[i] = lerp(a, b, t) + arch * 4 * t * (1 - t)
      fixed[i] = 1
    }
    return water
  })
  // Keep every slope walkable, starting from the heights that are given.
  const limit = (i: number, neighbour: number) => {
    const [a, b] = [points[i], points[neighbour]]
    const steepest = MAX_GRADE * Math.hypot(a[0] - b[0], a[1] - b[1])
    if (!fixed[i]) y[i] = clamp(y[i], y[neighbour] - steepest, y[neighbour] + steepest)
  }
  for (let i = 1; i < y.length - 1; i++) limit(i, i - 1)
  for (let i = y.length - 2; i > 0; i--) limit(i, i + 1)
  const walkable = smooth(y.map((h) => [h]), 90, (i) => fixed[i] === 1)
  // A last pass over everything rounds the corners where level parts end.
  const profile = smooth(walkable, 14)

  // The fourth value keeps track of where each point came from.
  const line = points.map(([x, z], i) => [x, profile[i][0], z, i])
  const { points: samples, length } = resample(line, ROUTE_SAMPLES, 3)
  const positionOf = (index: number) => {
    let s = 1
    while (s < ROUTE_SAMPLES - 1 && samples[s][3] < index) s++
    const [before, after] = [samples[s - 1][3], samples[s][3]]
    return (s - 1 + clamp((index - before) / (after - before || 1), 0, 1)) / (ROUTE_SAMPLES - 1)
  }
  return {
    points: new Float32Array(samples.flatMap(([x, h, z]) => [x, h, z])),
    length,
    rounds: waypoints.flatMap(({ kind }, w) =>
      kind === 'passing' ? [] : kind === 'shore' ? [0] : kind === 'summit' ? [1] : [positionOf(marks[w])],
    ),
    bridges: bridges.map(({ from, to }, i) => ({
      start: positionOf(from),
      end: positionOf(to),
      water: waters[i],
    })),
  }
}

export interface RouteField {
  /** Distance to the route per vertex, capped at `ROUTE_REACH`. */
  distance: Float32Array
  /** Progress (0 to 1) of the nearest route point per vertex. */
  progress: Float32Array
}

export function createRouteField({ points }: Pick<Route, 'points'>): RouteField {
  // Squared until the end: square roots dominate this loop otherwise.
  const distance = new Float32Array(GRID * GRID).fill(ROUTE_REACH * ROUTE_REACH)
  const progress = new Float32Array(GRID * GRID)
  const reach = Math.ceil(ROUTE_REACH / CELL)
  const samples = points.length / 3
  for (let s = 0; s < samples; s++) {
    const x = points[s * 3]
    const z = points[s * 3 + 2]
    const cx = Math.round((x + HALF) / CELL)
    const cz = Math.round((z + HALF) / CELL)
    for (let iz = Math.max(0, cz - reach); iz <= Math.min(GRID - 1, cz + reach); iz++) {
      const dz = gridToWorld(iz) - z
      for (let ix = Math.max(0, cx - reach); ix <= Math.min(GRID - 1, cx + reach); ix++) {
        const dx = gridToWorld(ix) - x
        const d = dx * dx + dz * dz
        const i = iz * GRID + ix
        if (d < distance[i]) {
          distance[i] = d
          progress[i] = s / (samples - 1)
        }
      }
    }
  }
  for (let i = 0; i < distance.length; i++) distance[i] = Math.sqrt(distance[i])
  return { distance, progress }
}

/**
 * Cuts or fills the ground beneath the route, so the line rests on it instead
 * of sinking in on the uphill side. Leaves rivers alone.
 */
export function cutBench(
  heights: Float32Array,
  { gap }: Rivers,
  { points, bridges }: Route,
  field: RouteField,
) {
  const last = ROUTE_SAMPLES - 1
  // The deeper the cut or the higher the fill, the wider the slopes beside it.
  const reach = Float32Array.from({ length: ROUTE_SAMPLES }, (_, s) => {
    const [x, y, z] = points.subarray(s * 3, s * 3 + 3)
    return Math.min(3.2, 1.8 + 0.9 * Math.abs(sampleHeight(heights, x, z) - y))
  })
  for (let i = 0; i < heights.length; i++) {
    const d = field.distance[i]
    if (d >= ROUTE_REACH || heights[i] <= WATER_LEVEL) continue
    const progress = field.progress[i]
    if (bridges.some(({ start, end }) => progress > start && progress < end)) continue
    const s = Math.round(progress * last)
    const y = points[s * 3 + 1]
    if (y <= WATER_LEVEL + 0.05) continue
    const firm = smoothstep(-0.35, 0.05, gap[i])
    // Falling away a little to both sides leaves the summit as the one top.
    heights[i] = lerp(heights[i], y - 0.03 * d, smoothstep(reach[s], 0.65, d) * firm)
  }
}

/**
 * Lifts the route, in gentle ramps, where the finished ground reaches above it.
 * The summit stays its highest point.
 */
export function liftRoute(heights: Float32Array, { points, bridges }: Route) {
  const missing = Array.from({ length: ROUTE_SAMPLES }, (_, s) => {
    const progress = s / (ROUTE_SAMPLES - 1)
    if (bridges.some(({ start, end }) => progress >= start && progress <= end)) return 0
    const [x, y, z] = points.subarray(s * 3, s * 3 + 3)
    return Math.max(0, sampleHeight(heights, x, z) - y)
  })
  const summit = points[points.length - 2]
  for (let s = 0; s < ROUTE_SAMPLES; s++) {
    let lift = 0
    for (let k = -LIFT_RAMP; k <= LIFT_RAMP; k++) {
      lift = Math.max(lift, (missing[s + k] ?? 0) * smoothstep(LIFT_RAMP, 0, Math.abs(k)))
    }
    const y = points[s * 3 + 1]
    points[s * 3 + 1] = Math.max(y, Math.min(y + lift, summit))
  }
}

/** Interpolated position at `progress` (0 to 1), written into `out`. */
export function pointOnRoute(
  { points }: Pick<Route, 'points'>,
  progress: number,
  out: { x: number; y: number; z: number },
) {
  const last = points.length / 3 - 1
  const s = clamp(progress, 0, 1) * last
  const i = Math.min(last - 1, Math.floor(s))
  const t = s - i
  out.x = lerp(points[i * 3], points[i * 3 + 3], t)
  out.y = lerp(points[i * 3 + 1], points[i * 3 + 4], t)
  out.z = lerp(points[i * 3 + 2], points[i * 3 + 5], t)
  return out
}

/** Where the route is after a number of rounds, which may be fractional. */
export function routeProgress({ rounds }: Route, done: number) {
  const last = rounds.length - 1
  if (done >= last) return 1
  const round = Math.max(0, Math.floor(done))
  return lerp(rounds[round], rounds[round + 1], clamp(done - round, 0, 1))
}

