import { createNoise2D } from 'simplex-noise'
import type { Shape } from './biomes'
import { clamp, lerp, smoothstep } from './math'
import { createRng, type Rng } from './rng'

/** Edge length of the square world, in world units. */
export const WORLD_SIZE = 120
export const HALF = WORLD_SIZE / 2
/** Vertices per side of the height grid. */
export const GRID = 321
export const CELL = WORLD_SIZE / (GRID - 1)
/** The water surface is always at this height. */
export const WATER_LEVEL = 0

/** Everything past this radius has dissolved into mist. */
export const VISIBLE_RADIUS = HALF * 0.97

export type Landform = 'lakes' | 'coast' | 'island' | 'archipelago'

const OCEAN_FLOOR = -3.6
const BASIN_DEPTH = -6
/** Height above the water from which on a biome fully forms the ground. */
const SHORE_RISE = 2.5

interface Feature {
  /** Centre and radius relative to half the world size. */
  u: number
  v: number
  radius: number
}

interface Mountain extends Feature {
  height: number
}

interface Lake extends Feature {
  depth: number
}

export interface Layout {
  landform: Landform
  /** Index 0 is the main mountain, which always holds the highest point. */
  mountains: Mountain[]
  /** Index 0 is the main basin, which always holds the lowest point. */
  lakes: Lake[]
}

export interface GridPoint {
  /** Index into `heights`. */
  index: number
  x: number
  y: number
  z: number
}

export interface Heightfield {
  heights: Float32Array
  layout: Layout
  lowest: GridPoint
  highest: GridPoint
}

export const gridToWorld = (i: number) => i * CELL - HALF

/** Bilinear height lookup. Positions outside the grid clamp to its edge. */
export function sampleHeight(heights: Float32Array, x: number, z: number) {
  const gx = clamp((x + HALF) / CELL, 0, GRID - 1.001)
  const gz = clamp((z + HALF) / CELL, 0, GRID - 1.001)
  const ix = gx | 0
  const iz = gz | 0
  const fx = gx - ix
  const fz = gz - iz
  const i = iz * GRID + ix
  return lerp(
    lerp(heights[i], heights[i + 1], fx),
    lerp(heights[i + GRID], heights[i + GRID + 1], fx),
    fz,
  )
}

const distance = (a: Feature, b: Feature) => Math.hypot(a.u - b.u, a.v - b.v)

/**
 * Places the large features. The main basin and the main mountain sit on
 * opposite sides of the centre, which guarantees the route a real journey.
 */
export function createLayout(seed: string): Layout {
  const rng = createRng(seed, 'layout')
  const landform = rng.pick<Landform>([
    'lakes',
    'lakes',
    'coast',
    'coast',
    'island',
    'archipelago',
  ])

  const axis = rng.range(0, Math.PI * 2)
  const polar = (angle: number, radius: number) => ({
    u: Math.cos(angle) * radius,
    v: Math.sin(angle) * radius,
  })

  const main: Mountain = {
    ...polar(axis, rng.range(0.3, 0.4)),
    radius: landform === 'archipelago' ? rng.range(0.4, 0.46) : rng.range(0.46, 0.56),
    height: rng.range(20, 24),
  }
  const basin: Lake = {
    ...polar(axis + Math.PI + rng.range(-0.55, 0.55), rng.range(0.36, 0.45)),
    // A lake is only this basin. Along a coast the open sea surrounds it.
    radius: rng.range(0.17, 0.23) + (landform === 'lakes' ? 0.045 : 0),
    depth: BASIN_DEPTH,
  }

  const mountains = [main]
  const wanted = landform === 'archipelago' ? rng.int(3, 6) : rng.int(1, 5)
  // Islands need open water between them. Mountains on land may form a range.
  const spacing = landform === 'archipelago' ? 1.08 : 0.55
  scatter(rng, wanted, 0.86, (spot) => {
    const mountain: Mountain = {
      ...spot,
      radius: landform === 'archipelago' ? rng.range(0.14, 0.3) : rng.range(0.2, 0.38),
      height: main.height * rng.range(0.3, 0.72),
    }
    // Beyond the basin a mountain would block the opening view of the summit.
    const beyondBasin =
      mountain.u * basin.u + mountain.v * basin.v > 0.8 * (basin.u ** 2 + basin.v ** 2)
    const clear =
      !beyondBasin &&
      distance(mountain, basin) > basin.radius + mountain.radius * 0.8 &&
      mountains.every((m) => distance(m, mountain) > (m.radius + mountain.radius) * spacing)
    if (clear) mountains.push(mountain)
    return clear
  })

  const lakes = [basin]
  const extraLakes =
    landform === 'lakes' ? rng.int(0, 3) : landform === 'archipelago' ? 0 : rng.int(0, 1)
  scatter(rng, extraLakes, 0.8, (spot) => {
    const lake: Lake = {
      ...spot,
      radius: rng.range(0.1, 0.19),
      depth: rng.range(-3.6, -2.6),
    }
    const clear =
      lakes.every((l) => distance(l, lake) > l.radius + lake.radius + 0.06) &&
      mountains.every((m) => distance(m, lake) > m.radius * 0.6 + lake.radius)
    if (clear) lakes.push(lake)
    return clear
  })

  return { landform, mountains, lakes }
}

/** Tries random spots until `count` were accepted, or it runs out of tries. */
function scatter(
  rng: Rng,
  count: number,
  maxRadius: number,
  accept: (spot: { u: number; v: number }) => boolean,
) {
  let placed = 0
  for (let attempt = 0; attempt < 60 && placed < count; attempt++) {
    const angle = rng.range(0, Math.PI * 2)
    const radius = Math.sqrt(rng.next()) * maxRadius
    if (accept({ u: Math.cos(angle) * radius, v: Math.sin(angle) * radius })) placed++
  }
}

/**
 * 1 on land, 0 on open sea, with everything between forming the shore.
 * `jitter` shifts the shore, which gives the coast its bays and headlands.
 */
type LandMask = (u: number, v: number, jitter: number) => number

function createLandMask({ landform, mountains, lakes }: Layout): LandMask {
  const [main] = mountains
  const [basin] = lakes
  // Distance from the main basin's centre to the open coast.
  const offshore = 0.13

  switch (landform) {
    case 'lakes':
      return () => 1
    case 'coast': {
      const length = Math.hypot(basin.u, basin.v)
      const du = basin.u / length
      const dv = basin.v / length
      const shore = length - offshore
      return (u, v, jitter) =>
        smoothstep(shore + 0.12, shore - 0.08, u * du + v * dv + jitter)
    }
    case 'island': {
      const cu = main.u * 0.55
      const cv = main.v * 0.55
      const shore = Math.hypot(basin.u - cu, basin.v - cv) - offshore
      return (u, v, jitter) =>
        smoothstep(shore + 0.12, shore - 0.1, Math.hypot(u - cu, v - cv) + jitter)
    }
    case 'archipelago':
      return (u, v, jitter) => {
        let sea = 1
        for (const m of mountains) {
          const d = Math.hypot(u - m.u, v - m.v) + jitter
          sea *= 1 - smoothstep(m.radius + 0.1, m.radius - 0.08, d)
        }
        return 1 - sea
      }
  }
}

export function createHeightfield(seed: string, shape: Shape): Heightfield {
  const layout = createLayout(seed)
  const noiseRng = createRng(seed, 'noise')
  const warpNoise = createNoise2D(noiseRng.next)
  const ridgeNoise = createNoise2D(noiseRng.next)
  const hillNoise = createNoise2D(noiseRng.next)
  const landMask = createLandMask(layout)
  const { ridges, terraces, crater } = shape
  const [main, ...others] = layout.mountains

  /** Ridged multifractal: 1 along crests, falling towards 0 in gullies. */
  const ridged = (u: number, v: number) => {
    let sum = 0
    let amplitude = 0.55
    let frequency = 2.6
    let weight = 1
    for (let octave = 0; octave < 4; octave++) {
      const n = 1 - Math.abs(ridgeNoise(u * frequency, v * frequency))
      const crest = n * n * weight
      sum += crest * amplitude
      weight = clamp(crest * 1.6, 0, 1)
      amplitude *= 0.48
      frequency *= 2.1
    }
    return sum
  }

  const count = GRID * GRID
  const ground = new Float32Array(count)
  const mainRock = new Float32Array(count)
  const otherRock = new Float32Array(count)
  const warpedU = new Float32Array(count)
  const warpedV = new Float32Array(count)
  let mainMax = 0
  let otherMax = 0

  const rock = (m: Mountain, u: number, v: number, crest: number, hole: number) => {
    const du = u - m.u
    const dv = v - m.v
    const d = Math.sqrt(du * du + dv * dv) / m.radius
    if (d >= 1) return 0
    const slope = Math.pow(1 - d, 1.2)
    // Noise sampled around a circle gives ridges that radiate from the summit.
    const spoke =
      1 -
      Math.abs(
        ridgeNoise(
          m.u * 9 + (du / m.radius / (d + 0.02)) * 1.15 + d * 0.4,
          m.v * 9 + (dv / m.radius / (d + 0.02)) * 1.15,
        ),
      )
    const relief = 1 - ridges * 0.52 * (1 - lerp(crest, spoke * spoke, 0.55))
    if (hole > 0) {
      const rim = Math.pow(1 - hole, 1.3)
      const cone = d < hole ? rim * (0.72 + 0.28 * smoothstep(0, hole, d)) : slope
      return m.height * cone * lerp(1, relief, 0.7)
    }
    // Relief fades out near the top, so every mountain ends in one clear summit.
    return m.height * slope * lerp(0.96, relief, smoothstep(0, 0.4, d))
  }

  for (let iz = 0, i = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++, i++) {
      const u0 = gridToWorld(ix) / HALF
      const v0 = gridToWorld(iz) / HALF
      const u =
        u0 +
        0.075 * warpNoise(u0 * 1.6, v0 * 1.6) +
        0.022 * warpNoise(u0 * 5.2 + 31, v0 * 5.2)
      const v =
        v0 +
        0.075 * warpNoise(u0 * 1.6 + 57, v0 * 1.6) +
        0.022 * warpNoise(u0 * 5.2, v0 * 5.2 + 83)
      warpedU[i] = u
      warpedV[i] = v

      const hills =
        2.4 + 1.1 * hillNoise(u0 * 2.1, v0 * 2.1) + 0.3 * hillNoise(u0 * 6.4, v0 * 6.4)
      const floor = OCEAN_FLOOR + 0.5 * hillNoise(u0 * 1.4 + 19, v0 * 1.4)
      const jitter = 0.055 * hillNoise(u0 * 4.3 + 7, v0 * 4.3) + 0.02 * hillNoise(u0 * 10, v0 * 10 + 3)
      ground[i] = lerp(floor, hills, landMask(u, v, jitter))

      const crest = ridged(u, v)
      mainRock[i] = rock(main, u, v, crest, crater)
      if (mainRock[i] > mainMax) mainMax = mainRock[i]

      // A power mean merges neighbouring mountains without a visible seam.
      let sum = 0
      for (const m of others) {
        const h = rock(m, u, v, crest, 0)
        sum += h * h * h
      }
      otherRock[i] = Math.cbrt(sum)
      if (otherRock[i] > otherMax) otherMax = otherRock[i]
    }
  }

  // The runner-up stays clearly below the main summit, whatever the noise did.
  const otherScale = otherMax > 0 ? Math.min(1, (0.78 * mainMax) / otherMax) : 1

  const heights = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const a = mainRock[i]
    const b = otherRock[i] * otherScale
    let h = ground[i] + Math.cbrt(a * a * a + b * b * b)

    for (const lake of layout.lakes) {
      const du = warpedU[i] - lake.u
      const dv = warpedV[i] - lake.v
      const d = Math.sqrt(du * du + dv * dv) / lake.radius
      if (d >= 1) continue
      const bowl = lake.depth * (1 - 0.3 * d * d)
      h = Math.min(h, lerp(h, bowl, smoothstep(1, 0.35, d)))
    }

    // Flatten both sides of the shore alike, for beaches and a clean waterline.
    h -= Math.sign(h) * 0.55 * (1 - Math.exp(-Math.abs(h) / 0.75))
    if (terraces > 0 && h > 0) h = lerp(h, shelf(h, 3.4), terraces * smoothstep(1, 4, h))
    heights[i] = h
  }

  return { heights, layout, ...findExtremes(heights) }
}

/**
 * Gives ground the form of another heightfield of the same seed. The shore and
 * everything below the water stay exactly as they are.
 */
export function reshape(ground: Float32Array, formed: Float32Array) {
  return ground.map((h, i) => {
    if (h <= WATER_LEVEL) return h
    const shaped = lerp(h, formed[i], smoothstep(0, SHORE_RISE, h))
    // Whatever the other form is like, land remains land.
    return Math.max(shaped, Math.min(h, 0.3))
  })
}

/** Remaps height into steps with walkable treads and steep risers. */
function shelf(h: number, step: number) {
  const level = Math.floor(h / step)
  const t = h / step - level
  return (level + lerp(t * 0.35, 1, smoothstep(0.42, 1, t))) * step
}

/** Finds the lowest and highest points of the visible terrain. */
export function findExtremes(heights: Float32Array) {
  let low = -1
  let high = -1
  for (let iz = 0, i = 0; iz < GRID; iz++) {
    const z = gridToWorld(iz)
    for (let ix = 0; ix < GRID; ix++, i++) {
      const x = gridToWorld(ix)
      if (x * x + z * z > VISIBLE_RADIUS * VISIBLE_RADIUS) continue
      if (low < 0 || heights[i] < heights[low]) low = i
      if (high < 0 || heights[i] > heights[high]) high = i
    }
  }
  const toPoint = (index: number): GridPoint => ({
    index,
    x: gridToWorld(index % GRID),
    y: heights[index],
    z: gridToWorld(Math.floor(index / GRID)),
  })
  return { lowest: toPoint(low), highest: toPoint(high) }
}
