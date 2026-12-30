import { createNoise2D } from 'simplex-noise'
import {
  CELL,
  GRID,
  HALF,
  WATER_LEVEL,
  gridToWorld,
  sampleHeight,
  type GridPoint,
} from './heightfield'
import { angleDelta, lerp, smoothstep } from './math'
import { atNodes, explore, toNode, toSpot, trace, type Spot } from './path-search'
import { smooth, space, type Point } from './polyline'
import { createRng, type Rng } from './rng'

export interface River {
  /** xyz triplets on the water surface, from the source to the mouth. */
  points: Float32Array
  /** Half the width of the water per point. */
  halfWidth: Float32Array
}

/** Where a river runs, seen from above. Its height depends on the ground. */
export interface Course {
  /** From the source to the mouth, `RIVER_SPACING` apart. */
  line: Point[]
  /** The earlier river it runs into, and the point of that one. */
  into?: { river: number; point: number }
}

export interface Rivers {
  list: River[]
  /** Distance to the nearest river bank per vertex, negative inside. */
  gap: Float32Array
  /** Index into `list` of the nearest river per vertex, -1 when far away. */
  nearest: Int8Array
  /** Point of that river closest to the vertex. */
  nearestPoint: Uint16Array
}

/** Distance between the points of a river. */
export const RIVER_SPACING = 0.25
/** Number of points from the source within which nothing crosses a river. */
export const HEADWATERS = 9 / RIVER_SPACING
/** Beyond this distance from its bank a river does not matter. */
export const GAP_REACH = 5
/** Tries to find springs for the rivers. Most fail quickly. */
const ATTEMPTS = 1600
/** Dry strip on both sides of the water that still belongs to a river. */
const BANK = 0.5
/** Width of the submerged edge, which keeps the bank clear of the waterline. */
const EDGE = 0.15

/** Carves rivers into the terrain, in place. */
export function carveRivers(heights: Float32Array, courses: Course[]): Rivers {
  const list: River[] = []
  for (const course of courses) list.push(fillRiver(heights, course, list))
  const rivers: Rivers = {
    list,
    gap: new Float32Array(GRID * GRID).fill(GAP_REACH),
    nearest: new Int8Array(GRID * GRID).fill(-1),
    nearestPoint: new Uint16Array(GRID * GRID),
  }
  list.forEach((river, index) => {
    carve(heights, river, rivers.gap)
    measure(rivers, index)
  })
  return rivers
}

/**
 * Tells how a place lies as seen from the summit: how far around it from the
 * start (in radians, either way), and how far out compared to the start.
 */
function bearings(start: Spot, highest: Spot) {
  const home = Math.atan2(start.z - highest.z, start.x - highest.x)
  const reach = Math.hypot(start.x - highest.x, start.z - highest.z)
  return ({ x, z }: Spot) => ({
    around: angleDelta(home, Math.atan2(z - highest.z, x - highest.x)),
    out: Math.hypot(x - highest.x, z - highest.z) / reach,
  })
}

/** Nodes that can be reached from `start` without crossing water. */
function mainland(heights: Float32Array, start: Spot) {
  const ground = atNodes(heights)
  const { cost } = explore([toNode(start)], (_, to, run) => (ground[to] > 0 ? run : Infinity))
  return (spot: Spot) => Number.isFinite(cost[toNode(spot)])
}

/** Rivers rise on the slopes and follow the valleys down to open water. */
export function layRivers(
  seed: string,
  heights: Float32Array,
  start: Spot,
  highest: GridPoint,
): Course[] {
  const rng = createRng(seed, 'rivers')
  const ground = atNodes(heights)
  const noise = createNoise2D(rng.next)
  const wander = Float32Array.from(ground, (_, id) => {
    const { x, z } = toSpot(id)
    return 0.5 + 0.5 * noise(x * 0.13, z * 0.13)
  })
  // Mouths keep some distance from the place where the route begins.
  const nearStart = Float32Array.from(ground, (_, id) => {
    const { x, z } = toSpot(id)
    return smoothstep(15, 5, Math.hypot(x - start.x, z - start.z))
  })
  const open: number[] = []
  ground.forEach((h, id) => h < -0.8 && open.push(id))
  // Searching from the water uphill finds the way down for every spring at once.
  const drainage = explore(open, (to, from, run) => {
    const uphill = Math.max(0, ground[to] - Math.max(ground[from], WATER_LEVEL))
    const level = 0.1 * Math.max(0, ground[from])
    return run * (1 + level + 1.6 * wander[from] + 6 * nearStart[from]) + uphill * 14
  })

  const bearing = bearings(start, highest)
  const reachable = mainland(heights, start)
  /** The river that runs through a node. */
  const taken = new Map<number, number>()
  const rivers: Course[] = []
  const springs: Spot[] = []
  const wanted = rng.next() < 0.65 ? 1 : 2
  for (let attempt = 0; attempt < ATTEMPTS && rivers.length < wanted; attempt++) {
    const angle = rng.range(0, Math.PI * 2)
    const radius = Math.sqrt(rng.next()) * HALF * 0.75
    const spring = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius }
    const node = toNode(spring)
    const elevation = ground[node] / highest.y
    if (elevation < 0.16 || elevation > 0.55 || drainage.previous[node] < 0) continue
    if (springs.some((s) => Math.hypot(s.x - spring.x, s.z - spring.z) < 14)) continue

    // From the spring down to the first water, or into a river laid earlier.
    const nodes = trace(drainage, node).reverse()
    const end = nodes.findIndex((id) => taken.has(id) || ground[id] < -0.35)
    const course = nodes.slice(0, end < 0 ? nodes.length : end + 1)
    const spots = course.map(toSpot)
    // Keep the start of the route clear, and rivers from running side by side.
    if (spots.some(({ x, z }) => Math.hypot(x - start.x, z - start.z) < 6)) continue
    const beside = spots.filter((spot) => rivers.some((other) => distanceTo(other, spot) < 5))
    if (beside.length > spots.length * 0.4) continue
    // The first river comes from high up and runs past the start on one side.
    // To the summit it is a detour around the spring, or a bridge.
    if (rivers.length === 0 && attempt < ATTEMPTS * 0.7) {
      const sweep = spots.map((spot) => Math.abs(bearing(spot).around))
      const sideways = Math.min(...sweep) < 0.15 || Math.max(...sweep) > 1.25
      if (!reachable(spring) || bearing(spring).out > 0.6 || sideways) continue
    }
    const joined = taken.get(course[course.length - 1])
    const river = layCourse(rng, spots, rivers, joined)
    if (!river) continue
    const length = river.line.length * RIVER_SPACING
    // Below that there is no room for a bridge between source and mouth.
    if (length < HEADWATERS * RIVER_SPACING + 7) continue
    for (const id of course) taken.set(id, rivers.length)
    rivers.push(river)
    springs.push(spring)
  }
  return rivers
}

/** Lets a line swing from side to side, except at its ends. */
function meander(line: Point[], rng: Rng) {
  const noise = createNoise2D(rng.next)
  const last = line.length - 1
  const swung = line.map(([x, z], i): Point => {
    const [ax, az] = line[Math.max(0, i - 2)]
    const [bx, bz] = line[Math.min(last, i + 2)]
    const length = Math.hypot(bx - ax, bz - az) || 1
    const calm = smoothstep(0, 16, Math.min(i, last - i))
    const swing = noise(i * RIVER_SPACING * 0.17, 0) * 1.5 * calm
    return [x - ((bz - az) / length) * swing, z + ((bx - ax) / length) * swing]
  })
  return smooth(space(swung, RIVER_SPACING), 8)
}

function layCourse(
  rng: Rng,
  spots: Spot[],
  rivers: Course[],
  joined: number | undefined,
): Course | null {
  if (spots.length < 6) return null
  const line: Point[] = spots.map(({ x, z }) => [x, z])
  let into: Course['into']
  if (joined !== undefined) {
    // End in the middle of the other river.
    const point = closestPoint(rivers[joined], spots[spots.length - 1])
    line[line.length - 1] = rivers[joined].line[point]
    into = { river: joined, point }
  }
  return { line: meander(smooth(space(line, RIVER_SPACING), 70), rng), into }
}

/** Gives a river its width, and a surface that suits the ground it runs through. */
function fillRiver(heights: Float32Array, { line, into }: Course, rivers: River[]): River {
  const level = into ? rivers[into.river].points[into.point * 3 + 1] : WATER_LEVEL

  // Water only ever runs downhill, so where the ground rises it cuts in.
  let surface = line.map(([x, z]) => [sampleHeight(heights, x, z) - 0.2])
  const settle = () => {
    for (let i = 0; i < surface.length; i++) {
      const [x, z] = line[i]
      const upstream = i > 0 ? surface[i - 1][0] : Infinity
      const y = Math.min(surface[i][0], upstream, sampleHeight(heights, x, z) - 0.15)
      surface[i] = [Math.max(level, y)]
    }
  }
  settle()
  surface = smooth(surface, 30)
  settle()

  const count = line.length
  const points = new Float32Array(count * 3)
  const halfWidth = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const [x, z] = line[i]
    // The last stretch dips below the water it runs into.
    const dive = 0.14 * smoothstep(count - 5, count - 1, i)
    points.set([x, surface[i][0] + 0.015 - dive, z], i * 3)
    const spring = 0.15 + 0.85 * smoothstep(0, 9, i)
    halfWidth[i] = lerp(0.42, 0.85, Math.min(1, (i * RIVER_SPACING) / 34)) * spring
  }
  return { points, halfWidth }
}

function closestPoint({ line }: Course, { x, z }: Spot) {
  let best = 0
  let closest = Infinity
  line.forEach(([px, pz], i) => {
    const d = (px - x) ** 2 + (pz - z) ** 2
    if (d < closest) {
      closest = d
      best = i
    }
  })
  return best
}

/** Every so many points of a river. */
export function alongRiver({ points }: River, every: number) {
  const spots: Spot[] = []
  for (let i = 0; i < points.length / 3; i += every) spots.push(pointOf(points, i))
  return spots
}

const pointOf = (points: Float32Array, i: number): Spot => ({
  x: points[i * 3],
  z: points[i * 3 + 2],
})

function distanceTo(course: Course, spot: Spot) {
  const [x, z] = course.line[closestPoint(course, spot)]
  return Math.hypot(x - spot.x, z - spot.z)
}

/** Calls `visit` for every vertex near a river, with its closest point. */
function eachVertex(
  { points }: River,
  reach: number,
  visit: (vertex: number, point: number, distance: number) => void,
) {
  const squared = new Float32Array(GRID * GRID).fill(reach * reach)
  const closest = new Uint16Array(GRID * GRID)
  const cells = Math.ceil(reach / CELL)
  for (let p = 0; p < points.length / 3; p++) {
    const x = points[p * 3]
    const z = points[p * 3 + 2]
    const cx = Math.round((x + HALF) / CELL)
    const cz = Math.round((z + HALF) / CELL)
    for (let iz = Math.max(0, cz - cells); iz <= Math.min(GRID - 1, cz + cells); iz++) {
      const dz = gridToWorld(iz) - z
      for (let ix = Math.max(0, cx - cells); ix <= Math.min(GRID - 1, cx + cells); ix++) {
        const dx = gridToWorld(ix) - x
        const d = dx * dx + dz * dz
        const vertex = iz * GRID + ix
        if (d >= squared[vertex]) continue
        squared[vertex] = d
        closest[vertex] = p
      }
    }
  }
  for (let vertex = 0; vertex < squared.length; vertex++) {
    if (squared[vertex] < reach * reach) visit(vertex, closest[vertex], Math.sqrt(squared[vertex]))
  }
}

/** Digs one river. `gap` tells where earlier ones run, which must stay open. */
function carve(heights: Float32Array, river: River, gap: Float32Array) {
  const { points, halfWidth } = river
  eachVertex(river, GAP_REACH, (vertex, point, d) => {
    const y = points[point * 3 + 1]
    const w = halfWidth[point]
    const h = heights[vertex]
    if (h <= WATER_LEVEL) return
    // A bed below the water, a low bank beside it, then the way back up or
    // down to the surrounding ground.
    const bank = y + 0.2
    let shaped: number
    if (d < w + EDGE) {
      shaped = lerp(y - 0.45, y - 0.12, (d / (w + EDGE)) ** 2)
    } else if (d < w + BANK) {
      shaped = lerp(y - 0.12, bank, (d - w - EDGE) / (BANK - EDGE))
    } else {
      const width = Math.min(GAP_REACH - w - BANK, 0.7 + 1.1 * Math.abs(h - bank))
      shaped = lerp(bank, h, smoothstep(w + BANK, w + BANK + width, d))
    }
    heights[vertex] = gap[vertex] < 0.4 ? Math.min(h, shaped) : shaped
  })
}

function measure({ list, gap, nearest, nearestPoint }: Rivers, index: number) {
  const { halfWidth } = list[index]
  eachVertex(list[index], GAP_REACH + 1, (vertex, point, d) => {
    const toBank = d - halfWidth[point] - BANK
    if (toBank >= gap[vertex]) return
    gap[vertex] = toBank
    nearest[vertex] = index
    nearestPoint[vertex] = point
  })
}
