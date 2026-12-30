import { PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import type { BiomeId } from './biomes'
import {
  OVERVIEW_PITCH,
  azimuthAt,
  cameraPose,
  fitRoute,
  occlusion,
  pitchAt,
} from './camera-rail'
import {
  CELL,
  GRID,
  HALF,
  VISIBLE_RADIUS,
  createLayout,
  gridToWorld,
  sampleHeight,
} from './heightfield'
import { roundDistance } from './pace'
import { ROUTE_SAMPLES, pointOnRoute, routeProgress } from './route'
import { createWorld, type World } from './world'

/** Vertices of the connected water body around the lowest point. */
function mainWater({ heights, lowest }: World) {
  const seen = new Uint8Array(heights.length)
  const stack = [lowest.index]
  seen[lowest.index] = 1
  const water: number[] = []
  while (stack.length > 0) {
    const i = stack.pop()!
    water.push(i)
    const x = i % GRID
    for (const n of [x > 0 ? i - 1 : -1, x < GRID - 1 ? i + 1 : -1, i - GRID, i + GRID]) {
      if (n < 0 || n >= heights.length || seen[n] || heights[n] > 0) continue
      seen[n] = 1
      stack.push(n)
    }
  }
  return water
}

const onBridge = ({ route }: World, progress: number, margin = 0) =>
  route.bridges.some(({ start, end }) => progress > start - margin && progress < end + margin)

/** Fraction of the route on which terrain hides any of the current position. */
function hiddenFraction({ heights, route, cameraRail }: World) {
  let hidden = 0
  for (let s = 0; s <= 100; s++) {
    const target = pointOnRoute(route, s / 100, { x: 0, y: 0, z: 0 })
    const azimuth = azimuthAt(cameraRail, s / 100)
    const { pitch, distance } = cameraPose(s / 100)
    const view = { pitch: pitchAt(cameraRail, s / 100, pitch), distance }
    if (occlusion(heights, target, azimuth, view) > 0.02) hidden++
  }
  return hidden / 101
}

/**
 * Every seed must give a mountain, water, and an eventful route between them.
 * Each biome has its own test file, so that they run in parallel.
 */
export function checkWorlds(biome: BiomeId, seeds = 8) {
  const worlds: World[] = []
  const roundsOf = (i: number) => [4, 1, 12, 4, 2, 7, 4, 3][i % 8]
  const focusOf = (i: number) => [50, 90, 25, 15, 25, 50, 5, 35][i % 8]

  const setups = Array.from(
    { length: seeds },
    (_, i) => [`${biome}-${i}`, roundsOf(i), focusOf(i)] as const,
  )
  it.each(setups)(
    '%s in %i rounds of %i minutes',
    (seed, rounds, focus) => {
      const distance = roundDistance(focus, rounds)
      const world = createWorld(seed, biome, rounds, distance)
      worlds.push(world)
      const water = mainWater(world)
      checkLand(world, water)
      checkRivers(world)
      checkRoute(world, water)
      checkLength(world, distance * rounds)
      checkStops(world, rounds)
      checkOverview(world)
    },
  )

  it(`${biome} keeps the current position in view`, () => {
    const hidden = worlds.map(hiddenFraction)
    expect(hidden.reduce((sum, value) => sum + value, 0) / hidden.length).toBeLessThan(0.01)
  })

  it(`${biome} leads over bridges, and downhill now and then`, () => {
    const share = (test: (world: World) => boolean) => worlds.filter(test).length / worlds.length
    expect(share(({ route }) => route.bridges.length > 0)).toBeGreaterThan(0.7)
    expect(share((world) => descent(world) > 1)).toBeGreaterThan(0.7)
  })
}

/** Height lost along the way, in world units. */
function descent({ route: { points } }: World) {
  let sum = 0
  for (let s = 1; s < ROUTE_SAMPLES; s++) sum += Math.max(0, points[s * 3 - 2] - points[s * 3 + 1])
  return sum
}

function checkLand({ seed, heights, lowest, highest }: World, water: number[]) {
  // One main mountain, high above the water.
  expect(highest.y).toBeGreaterThan(16)
  const [main] = createLayout(seed).mountains
  const offCentre = Math.hypot(highest.x / HALF - main.u, highest.z / HALF - main.v)
  expect(offCentre).toBeLessThan(main.radius * 0.5)

  // Water worth the name, holding the lowest point.
  expect(lowest.y).toBeLessThan(-3)
  expect(water.length).toBeGreaterThan(GRID * GRID * 0.012)

  // Both extremes are unique within the visible terrain.
  let rivals = 0
  for (let i = 0; i < heights.length; i++) {
    const x = gridToWorld(i % GRID)
    const z = gridToWorld(Math.floor(i / GRID))
    if (Math.hypot(x, z) > VISIBLE_RADIUS) continue
    if (i !== highest.index && heights[i] >= highest.y) rivals++
    if (i !== lowest.index && heights[i] <= lowest.y) rivals++
  }
  expect(rivals).toBe(0)
}

function checkRivers({ heights, rivers }: World) {
  expect(rivers.list.length).toBeGreaterThan(0)
  expect(rivers.list.length).toBeLessThan(3)
  for (const { points } of rivers.list) {
    let uphill = 0
    let buried = 0
    for (let i = 3; i < points.length; i += 3) {
      if (points[i + 1] > points[i - 2] + 1e-4) uphill++
      if (sampleHeight(heights, points[i], points[i + 2]) > points[i + 1]) buried++
    }
    expect(uphill).toBe(0)
    expect(buried / (points.length / 3)).toBeLessThan(0.05)
  }
}

function checkRoute(world: World, water: number[]) {
  const { heights, highest, rivers, route } = world
  const { points } = route
  const at = (progress: number) => pointOnRoute(route, progress, { x: 0, y: 0, z: 0 })

  // It starts at the shore of the main water or on another hill, and ends on top.
  const start = at(0)
  if (world.start.kind === 'hill') {
    expect(start.y).toBeGreaterThan(highest.y * 0.2)
    expect(start.y).toBeLessThan(highest.y * 0.9)
    // The first steps lead downhill, however long the route is.
    expect(at(10 / route.length).y).toBeLessThan(start.y)
  } else {
    let toWater = Infinity
    for (const i of water) {
      const dx = gridToWorld(i % GRID) - start.x
      const dz = gridToWorld(Math.floor(i / GRID)) - start.z
      toWater = Math.min(toWater, Math.hypot(dx, dz))
    }
    expect(toWater).toBeLessThan(CELL * 2.5)
    expect(start.y).toBeLessThan(0.3)
  }
  expect(Math.hypot(at(1).x - highest.x, at(1).z - highest.z)).toBeLessThan(0.01)
  expect(at(1).y).toBeCloseTo(highest.y, 1)
  expect(route.length).toBeGreaterThan(35)

  let wet = 0
  let adrift = 0
  let unbridged = 0
  let longest = 0
  for (let s = 0; s < ROUTE_SAMPLES; s++) {
    const [x, y, z] = points.subarray(s * 3, s * 3 + 3)
    if (s > 0) {
      const [bx, by, bz] = points.subarray(s * 3 - 3, s * 3)
      longest = Math.max(longest, Math.hypot(x - bx, y - by, z - bz))
    }
    // Next to a bridge the footings bridge the gap to the ground.
    if (onBridge(world, s / (ROUTE_SAMPLES - 1), 0.006)) continue
    const ground = sampleHeight(heights, x, z)
    if (ground <= 0) wet++
    if (Math.abs(ground - y) > 0.4) adrift++
    if (sampleHeight(rivers.gap, x, z) < -0.2) unbridged++
  }
  expect(wet).toBeLessThan(ROUTE_SAMPLES * 0.01)
  expect(adrift).toBeLessThan(ROUTE_SAMPLES * 0.02)
  expect(unbridged).toBe(0)
  // Evenly spaced, so equal time covers equal distance within a round.
  expect(longest).toBeLessThan((route.length / (ROUTE_SAMPLES - 1)) * 1.6)

  // Bridges clear the water, and none is close to a source.
  for (const { start, end, water: level } of route.bridges) {
    expect((end - start) * route.length).toBeLessThan(9)
    const middle = at((start + end) / 2)
    expect(middle.y - level).toBeGreaterThan(0.5)
    for (const { points } of rivers.list) {
      expect(Math.hypot(middle.x - points[0], middle.z - points[2])).toBeGreaterThan(5)
    }
  }
}

/** The route is about as long as wanted. Not every landscape has room for more. */
function checkLength({ route }: World, wanted: number) {
  expect(route.length).toBeGreaterThan(wanted * 0.6)
  expect(route.length).toBeLessThan(wanted * 1.6)
}

function checkStops({ heights, biome, route, stops }: World, rounds: number) {
  expect(route.rounds).toHaveLength(rounds + 1)
  expect(routeProgress(route, 0)).toBe(0)
  expect(routeProgress(route, rounds)).toBe(1)
  expect(routeProgress(route, Infinity)).toBe(1)
  for (let round = 1; round <= rounds; round++) {
    const share = (route.rounds[round] - route.rounds[round - 1]) * rounds
    expect(share).toBeGreaterThan(0.25)
    expect(share).toBeLessThan(3)
  }

  // Every break has its own place, on level ground with the route beside it.
  expect(stops).toHaveLength(rounds - 1)
  stops.forEach((stop, i) => {
    expect(biome.scene.stops.kinds).toContain(stop.kind)
    expect(stop.kind).not.toBe(stops[i + 1]?.kind)
    expect(stop.progress).toBe(routeProgress(route, i + 1))
    const beside = pointOnRoute(route, stop.progress, { x: 0, y: 0, z: 0 })
    const distance = Math.hypot(stop.x - beside.x, stop.z - beside.z)
    expect(distance).toBeGreaterThan(2.2)
    expect(distance).toBeLessThan(4.5)
    expect(Math.abs(beside.y - stop.y)).toBeLessThan(0.15)
    for (const t of [0.25, 0.5, 0.75, 1]) {
      const x = beside.x + (stop.x - beside.x) * t
      const z = beside.z + (stop.z - beside.z) * t
      expect(Math.abs(sampleHeight(heights, x, z) - stop.y)).toBeLessThan(0.3)
    }
  })
}

/** The overview contains the whole route, whatever shape the window has. */
function checkOverview({ route, overviewAzimuth }: World) {
  for (const [tanX, tanY] of [[0.6, 0.36], [0.17, 0.36], [0.3, 0.1]]) {
    const { center, distance } = fitRoute(route, overviewAzimuth, OVERVIEW_PITCH, tanX, tanY)
    const camera = new PerspectiveCamera((Math.atan(tanY) * 360) / Math.PI, tanX / tanY, 0.1, 1000)
    const flat = Math.cos(OVERVIEW_PITCH) * distance
    camera.position.set(
      center.x + Math.cos(overviewAzimuth) * flat,
      center.y + Math.sin(OVERVIEW_PITCH) * distance,
      center.z + Math.sin(overviewAzimuth) * flat,
    )
    camera.lookAt(center.x, center.y, center.z)
    camera.updateMatrixWorld()
    let reach = 0
    for (let s = 0; s < ROUTE_SAMPLES; s++) {
      const { x, y } = new Vector3().fromArray(route.points, s * 3).project(camera)
      reach = Math.max(reach, Math.abs(x), Math.abs(y))
    }
    expect(reach).toBeLessThan(1.02)
    expect(reach).toBeGreaterThan(0.8)
  }
}
