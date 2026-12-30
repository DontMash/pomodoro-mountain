import { CELL, VISIBLE_RADIUS, WATER_LEVEL, type GridPoint } from './heightfield'
import { clamp, lerp } from './math'
import { NODES, atNodes, explore, toNode, toSpot, trace, type Spot } from './path-search'
import { createRng } from './rng'
import { BEACH_COST } from './route'

/** Where the journey begins. */
export interface Start extends Spot {
  kind: 'shore' | 'hill'
  y: number
}

/** The top of a hill or mountain other than the highest one. */
export interface Hill extends Spot {
  y: number
}

const WATER_COST = 1.9
/** Makes entering another lake after landing a last resort. */
const EMBARK_COST = 60
/** Height above the water where a journey from the shore begins. */
const SHORE_HEIGHT = 0.06
/** A hill is the highest place within this distance. */
const HILL_REACH = 5
/** Chance to begin on a hill, if there is a suitable one. */
const HILL_START = 0.85
/** How far from the summit a hill has to be to begin there. */
const HILL_DISTANCE = 24
/** Further out than this, mist would cover the opening view. */
const HILL_OUTSKIRTS = VISIBLE_RADIUS * 0.64

/** Begins on another hill or at the shore, as the seed decides. */
export function chooseStart(
  seed: string,
  heights: Float32Array,
  hills: Hill[],
  lowest: GridPoint,
  highest: GridPoint,
): Start {
  const rng = createRng(seed, 'start')
  const suitable = hills.filter(
    ({ x, y, z }) =>
      y > highest.y * 0.25 &&
      Math.hypot(x, z) < HILL_OUTSKIRTS &&
      Math.hypot(x - highest.x, z - highest.z) > HILL_DISTANCE,
  )
  if (suitable.length > 0 && rng.next() < HILL_START) return { kind: 'hill', ...rng.pick(suitable) }
  return { kind: 'shore', y: WATER_LEVEL + SHORE_HEIGHT, ...findShore(heights, lowest, highest) }
}

/** The point on the shore where the way from the lowest water to the summit lands. */
function findShore(heights: Float32Array, lowest: GridPoint, highest: GridPoint): Spot {
  const ground = atNodes(heights)
  const goal = toNode(highest)
  const tree = explore(
    [toNode(lowest)],
    (from, to, run) => {
      const h = ground[from]
      const nh = ground[to]
      if (nh <= WATER_LEVEL) return run * WATER_COST + (h > WATER_LEVEL ? EMBARK_COST : 0)
      const grade = (nh - Math.max(h, WATER_LEVEL)) / run / 0.24
      return run * (1 + grade * grade) * (nh < 0.5 ? BEACH_COST : 1)
    },
    goal,
  )
  const nodes = trace(tree, goal)
  // Walking back from the summit, the first water marks the shore.
  let last = nodes.length - 1
  while (last > 0 && ground[nodes[last]] > WATER_LEVEL) last--
  const water = toSpot(nodes[last])
  const land = toSpot(nodes[last + 1])
  const [low, high] = [ground[nodes[last]], ground[nodes[last + 1]]]
  const t = clamp((WATER_LEVEL + SHORE_HEIGHT - low) / (high - low), 0, 1)
  return { x: lerp(water.x, land.x, t), z: lerp(water.z, land.z, t) }
}

/**
 * Finds the hills that can be reached from the summit over land, and that rise
 * clearly above the lowest place on the way there.
 */
export function findHills(heights: Float32Array, highest: GridPoint): Hill[] {
  const ground = atNodes(heights)
  // Avoiding descents leads along the ridges, so the dips found are real ones.
  const ways = explore([toNode(highest)], (from, to, run) =>
    ground[to] <= WATER_LEVEL ? Infinity : run + Math.max(0, ground[from] - ground[to]) * 12,
  )
  const reach = Math.round(HILL_REACH / (CELL * 2))
  const isTop = (node: number) => {
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const other = node + dz * NODES + dx
        if (ground[other] > ground[node] || (ground[other] === ground[node] && other < node)) return false
      }
    }
    return true
  }

  const hills: Hill[] = []
  for (let node = 0; node < ground.length; node++) {
    const y = ground[node]
    if (y < highest.y * 0.18 || !Number.isFinite(ways.cost[node])) continue
    const { x, z } = toSpot(node)
    if (Math.hypot(x, z) > VISIBLE_RADIUS * 0.78) continue
    if (Math.hypot(x - highest.x, z - highest.z) < 12 || !isTop(node)) continue
    const dip = Math.min(...trace(ways, node).map((id) => ground[id]))
    if (y - dip > Math.max(1.6, y * 0.25)) hills.push({ x, y, z })
  }
  return hills.sort((a, b) => b.y - a.y)
}
