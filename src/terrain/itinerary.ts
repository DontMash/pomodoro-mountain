import { HALF, VISIBLE_RADIUS, sampleHeight, type GridPoint } from './heightfield'
import { gridIndex } from './light'
import { atNodes, explore, toNode, toSpot, trace, type Spot } from './path-search'
import { HEADWATERS, RIVER_SPACING, alongRiver, type Rivers } from './rivers'
import { createRng, type Rng } from './rng'
import type { Hill, Start } from './start'

/** A place the route visits. Rounds end at stops and at the summit. */
export interface Waypoint extends Spot {
  kind: 'shore' | 'stop' | 'passing' | 'summit'
  /** Where to cross rivers on the way here from the previous waypoint. */
  crossings: Spot[]
}

interface Site extends Spot {
  h: number
  /** What speaks against this place, 0 for perfect. */
  cost: number
}

interface Plan {
  cost: number
  site: Site
  before: Plan | null
  crossings: Crossing[]
  /** Rivers crossed so far. */
  crossed: number[]
  /** Whether a leg led noticeably downhill. */
  descended: boolean
  depth: number
}

interface Crossing extends Spot {
  /** Position along the leg, 0 to 1. */
  t: number
  river: number
}

/** Distance walked per distance as the crow flies, since no way is straight. */
const DETOUR = 1.38
/** Length of a leg that leaves room for turns, as the crow flies. */
const LEG = 9
/** The legs together have to be this long, relative to the direct way. */
const SLACK = 1.08
/** How much of the wanted distance to try next when it does not fit. */
const SHORTEN = 0.85
/** Partial plans to keep per combination of features seen so far. */
const BEAM = 24
/** Height that has to be lost on a leg for it to count as going downhill. */
const DESCENT = 2.2
/** Lengths of the legs to try, relative to the usual one. */
const LENGTHS = [1, 0.88, 0.77, 1.13, 1.28]
/** Journeys to return. How long and how tangled they are shows once they are drawn. */
const ALTERNATIVES = 14

/**
 * Plans the journey: where the breaks take place, and how it winds through
 * the landscape. Prefers level places, other hills on the way, descents between
 * the climbs, and a leg that leads across a river. Every round should be about
 * `distance` long, or shorter where that does not fit into the landscape.
 * Yields one group of similar plans after the other, the preferred ones first.
 */
export function* planJourneys(
  seed: string,
  heights: Float32Array,
  shore: Float32Array,
  rivers: Rivers,
  hills: Hill[],
  start: Start,
  highest: GridPoint,
  rounds: number,
  distance: number,
): Generator<Waypoint[][]> {
  const direct = Math.hypot(highest.x - start.x, highest.z - start.z)
  const land = findLand(heights, rivers, start)
  const tops = findTops(hills, rivers, start)
  const usualLegs = (length: number) => Math.max(1, Math.round(length / DETOUR / LEG))

  /** The best plans with this many legs in every round, if there are any. */
  const attempt = (perRound: number, length: number) => {
    const legs = rounds * perRound
    const rng = createRng(seed, `journey ${legs}`)
    const sites = [...findSites(rng, heights, shore, rivers, land, highest), ...tops]
    const leg = Math.max(length / DETOUR / perRound, (direct * SLACK) / legs)
    // Every search has other wishes and another length for the legs. The later
    // ones are for when no way led across a river.
    const plans: Plan[] = []
    for (const [i, factor] of LENGTHS.entries()) {
      if (i >= 3 && plans.some(({ crossed }) => crossed.length > 0)) break
      plans.push(...search(rng, heights, rivers, sites, start, highest, legs, leg * factor))
    }
    plans.sort((a, b) => a.cost - b.cost)
    return plans.slice(0, ALTERNATIVES).map((plan) => toWaypoints(plan, legs, perRound))
  }

  // Where the wanted distance does not fit, a shorter journey might, down to
  // what it takes to reach the summit at all. Many stops may need a longer one.
  const least = direct * SLACK * DETOUR
  const lengths = [distance]
  while (lengths.at(-1)! * rounds >= least) lengths.push(lengths.at(-1)! * SHORTEN)
  for (let i = 1; i <= 4; i++) lengths.push(distance / SHORTEN ** i)
  for (const length of lengths) {
    // Another number of legs may fit where the usual one does not.
    const usual = usualLegs(length)
    for (const perRound of [usual, usual - 1, usual + 1]) {
      const plans = perRound > 0 ? attempt(perRound, length) : []
      if (plans.length > 0) yield plans
    }
  }
  yield [straight(heights, start, highest, rounds, usualLegs(distance))]
}

const kindOf = (leg: number, legs: number, perRound: number): Waypoint['kind'] =>
  leg === legs ? 'summit' : leg % perRound === 0 ? 'stop' : 'passing'

/** The places of a finished plan in the order of the journey. */
function toWaypoints(plan: Plan, legs: number, perRound: number) {
  const waypoints: Waypoint[] = []
  for (let at: Plan | null = plan; at; at = at.before) {
    const { x, z } = at.site
    const kind = at.depth === 0 ? 'shore' : kindOf(at.depth, legs, perRound)
    waypoints.push({ x, z, kind, crossings: at.crossings.sort((a, b) => a.t - b.t) })
  }
  return waypoints.reverse()
}

/** Fallback for cramped terrain: evenly spaced places on the direct way. */
function straight(
  heights: Float32Array,
  start: Spot,
  highest: Spot,
  rounds: number,
  perRound: number,
): Waypoint[] {
  const legs = rounds * perRound
  const ground = atNodes(heights)
  const goal = toNode(highest)
  const step = (_: number, to: number, run: number) => run * (ground[to] > 0 ? 1 : 30)
  const nodes = trace(explore([toNode(start)], step, goal), goal)
  return Array.from({ length: legs + 1 }, (_, leg) => {
    const spot = toSpot(nodes[Math.round((leg / legs) * (nodes.length - 1))])
    if (leg === 0) return { ...start, kind: 'shore', crossings: [] }
    if (leg === legs) return { x: highest.x, z: highest.z, kind: 'summit', crossings: [] }
    return { ...spot, kind: kindOf(leg, legs, perRound), crossings: [] }
  })
}

/** Finite wherever one can walk from the start. */
function findLand(heights: Float32Array, { gap }: Rivers, start: Spot) {
  const ground = atNodes(heights)
  // Rivers reach below the water level near their mouth, but bridges cross them.
  return explore([toNode(start)], (_, to, run) => {
    const { x, z } = toSpot(to)
    return ground[to] > 0 || gap[gridIndex(x, z)] < 0 ? run : Infinity
  }).cost
}

/** Places with enough dry and even ground for a break. */
function findSites(
  rng: Rng,
  heights: Float32Array,
  shore: Float32Array,
  { gap }: Rivers,
  land: Float64Array,
  highest: GridPoint,
) {
  const sites: Site[] = []
  const spacing = 2
  for (let gz = -HALF; gz < HALF; gz += spacing) {
    for (let gx = -HALF; gx < HALF; gx += spacing) {
      const x = gx + rng.next() * spacing
      const z = gz + rng.next() * spacing
      const mood = rng.next()
      if (Math.hypot(x, z) > VISIBLE_RADIUS * 0.82) continue
      const i = gridIndex(x, z)
      const node = toNode({ x, z })
      if (heights[i] < 0.5 || shore[i] > -3.4 || gap[i] < 3) continue
      if (!Number.isFinite(land[node])) continue
      if (Math.hypot(x - highest.x, z - highest.z) < 7) continue
      let high = -Infinity
      let low = Infinity
      for (let k = 0; k < 8; k++) {
        const angle = (k / 8) * Math.PI * 2
        const h = sampleHeight(heights, x + Math.cos(angle) * 2, z + Math.sin(angle) * 2)
        high = Math.max(high, h)
        low = Math.min(low, h)
      }
      if (high - low > 4.4) continue
      sites.push({ x, z, h: heights[i], cost: (high - low) * 0.5 + mood * 0.8 })
    }
  }
  return sites
}

/** Tops of other hills, which give the journey more ups and downs. */
function findTops(hills: Hill[], { gap }: Rivers, start: Start): Site[] {
  return hills
    .filter(({ x, z }) => gap[gridIndex(x, z)] > 3 && Math.hypot(x - start.x, z - start.z) > 9)
    .map(({ x, y, z }) => ({ x, z, h: y, cost: -5 }))
}

/** Beam search: extends the best partial plans leg by leg. */
function search(
  rng: Rng,
  heights: Float32Array,
  rivers: Rivers,
  sites: Site[],
  start: Start,
  highest: GridPoint,
  legs: number,
  length: number,
): Plan[] {
  const goal: Site = { x: highest.x, z: highest.z, h: highest.y, cost: 0 }
  // Some legs should lead down again: never the outer ones, nor two in a row.
  const wishes = Array.from({ length: legs }, () => 0)
  for (let leg = rng.int(1, 2); leg < legs - 1; leg += rng.int(2, 3)) {
    wishes[leg] = -rng.range(0.1, 0.28) * highest.y
  }
  const lines = rivers.list.map((river) => alongRiver(river, COARSE))
  const crossingsOf = (a: Spot, b: Spot) => intersect(rivers, lines, a, b)

  let beam: Plan[] = [
    {
      cost: 0,
      site: { x: start.x, z: start.z, h: start.y, cost: 0 },
      before: null,
      crossings: [],
      crossed: [],
      descended: false,
      depth: 0,
    },
  ]
  for (let leg = 0; leg < legs; leg++) {
    const next: Plan[] = []
    const remaining = legs - leg - 1
    for (const plan of beam) {
      for (const site of remaining === 0 ? [goal] : sites) {
        const from = plan.site
        // Most sites are too far away, so tell those apart quickly.
        const squared = (site.x - from.x) ** 2 + (site.z - from.z) ** 2
        if (squared < (length * 0.55) ** 2 || squared > (length * 1.5) ** 2) continue
        const d = Math.sqrt(squared)
        const toGoal = Math.hypot(goal.x - site.x, goal.z - site.z)
        if (toGoal > remaining * length * 1.25) continue
        if (remaining > 1 && toGoal < length * 0.75) continue

        let cost = plan.cost + site.cost + ((d - length) / length) ** 2 * 5
        // What is left to climb has to fit into the remaining legs.
        const grade = (goal.h - site.h) / Math.max(1, remaining * length)
        if (remaining > 0) cost += Math.max(0, grade - 0.75) * 24
        cost += Math.max(0, Math.abs(site.h - from.h) / d - 0.7) * 14
        const wish = wishes[leg]
        if (wish < 0) cost += Math.min(9, Math.abs(site.h - from.h - wish) * 1.3)
        // Climbing early leaves something to descend from.
        else if (wishes[leg + 1] < 0) cost += Math.max(0, 0.3 * goal.h - site.h) * 0.5
        if (cost > plan.cost + 30) continue

        if (plan.before) {
          const ax = from.x - plan.before.site.x
          const az = from.z - plan.before.site.z
          const cos = (ax * (site.x - from.x) + az * (site.z - from.z)) / (Math.hypot(ax, az) * d)
          if (cos < -0.55) continue
          cost += (1 - cos) * 0.7
        }
        if (tangled(plan, site, Math.min(5, length * 0.55))) continue
        const wet = wetness(heights, rivers, from, site)
        if (wet > 0.12) continue
        cost += wet * 20

        next.push({
          cost,
          site,
          before: plan,
          crossings: [],
          crossed: plan.crossed,
          descended: plan.descended || from.h - site.h > DESCENT,
          depth: leg + 1,
        })
      }
    }
    for (const plan of next) {
      plan.crossings = crossingsOf(plan.before!.site, plan.site)
      for (const { river } of plan.crossings) {
        // The first bridge is what makes the journey interesting. Going back
        // over the same river is not.
        plan.cost += plan.crossed.length === 0 ? -18 : plan.crossed.includes(river) ? 8 : -2
        plan.crossed = [...plan.crossed, river]
      }
      if (plan.crossings.length > 1) plan.cost += 2
      if (plan.descended && !plan.before!.descended) plan.cost -= 10
    }
    next.sort((a, b) => a.cost - b.cost)
    beam = spread(next)
  }
  return beam
}

/**
 * The best plans, but only a few that end at the same place. Those that saw the
 * same features compete with each other, or an early descent would end all plans
 * that lead to a river.
 */
function spread(plans: Plan[]) {
  const seen = new Map<Site, number>()
  const groups = [0, 0, 0, 0]
  const kept: Plan[] = []
  for (const plan of plans) {
    const group = (plan.crossed.length > 0 ? 1 : 0) + (plan.descended ? 2 : 0)
    const count = seen.get(plan.site) ?? 0
    if (count >= 3 || groups[group] >= BEAM) continue
    seen.set(plan.site, count + 1)
    groups[group]++
    kept.push(plan)
  }
  return kept
}

/** Whether a new leg would come too close to the way so far. */
function tangled(plan: Plan, site: Site, room: number) {
  const from = plan.site
  for (let at: Plan | null = plan; at?.before; at = at.before) {
    const a = at.before.site
    const b = at.site
    if (distanceToSegment(site, a, b) < room) return true
    if (at !== plan && distanceToSegment(a, from, site) < room) return true
    if (at !== plan && cross(a, b, from, site)) return true
  }
  return false
}

function distanceToSegment(p: Spot, a: Spot, b: Spot) {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
}

const side = (a: Spot, b: Spot, p: Spot) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)

const cross = (a: Spot, b: Spot, c: Spot, d: Spot) =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0

/** Fraction of the straight line that leads through lakes or the sea. */
function wetness(heights: Float32Array, { gap }: Rivers, a: Spot, b: Spot) {
  const steps = 10
  let wet = 0
  for (let s = 1; s < steps; s++) {
    const i = gridIndex(a.x + ((b.x - a.x) * s) / steps, a.z + ((b.z - a.z) * s) / steps)
    if (heights[i] <= 0 && gap[i] > 0) wet++
  }
  return wet / (steps - 1)
}

/** Spacing of river points, enough to tell where a line crosses it. */
const COARSE = 5

/** Where the straight line from `a` to `b` crosses rivers, if in good places. */
function intersect({ list }: Rivers, lines: Spot[][], a: Spot, b: Spot) {
  const found: Crossing[] = []
  lines.forEach((line, r) => {
    for (let i = 1; i < line.length; i++) {
      if (!cross(a, b, line[i - 1], line[i])) continue
      const { points } = list[r]
      // Neither close to the source nor at the mouth. Look nearby instead.
      const [from, to] = [HEADWATERS + 2, points.length / 3 - 14]
      if (from > to) continue
      const p = Math.round(Math.max(from, Math.min(to, (i - 0.5) * COARSE)))
      if (Math.abs(p - i * COARSE) * RIVER_SPACING > 4) continue
      const spot = { x: points[p * 3], z: points[p * 3 + 2] }
      const span = (b.x - a.x) ** 2 + (b.z - a.z) ** 2
      const t = ((spot.x - a.x) * (b.x - a.x) + (spot.z - a.z) * (b.z - a.z)) / span
      found.push({ ...spot, t, river: r })
      break
    }
  })
  return found
}
