import { CELL, GRID, WATER_LEVEL } from './heightfield'
import { clamp } from './math'

/** Separable box blur, two passes, clamped at the edges. */
export function blur(source: Float32Array, radius: number) {
  let input = source
  for (const [step, line] of [
    [1, GRID],
    [GRID, 1],
    [1, GRID],
    [GRID, 1],
  ]) {
    const output = new Float32Array(input.length)
    for (let row = 0; row < GRID; row++) {
      const at = (k: number) => input[row * line + clamp(k, 0, GRID - 1) * step]
      let sum = 0
      for (let k = -radius; k <= radius; k++) sum += at(k)
      for (let k = 0; k < GRID; k++) {
        output[row * line + k * step] = sum / (radius * 2 + 1)
        sum += at(k + radius + 1) - at(k - radius)
      }
    }
    input = output
  }
  return input
}

/** Smoothed distance to the nearest shore: positive on water, negative on land. */
export function shoreDistance(heights: Float32Array) {
  const water = distanceToOther(heights, (h) => h <= WATER_LEVEL)
  const land = distanceToOther(heights, (h) => h > WATER_LEVEL)
  return blur(
    water.map((d, i) => d - land[i]),
    2,
  )
}

/**
 * For every vertex on one side of the shore, the distance to the other side.
 * Starts from the exact crossing points, then spreads in two chamfer passes.
 */
function distanceToOther(heights: Float32Array, inside: (h: number) => boolean) {
  const distance = new Float32Array(heights.length)
  const a = CELL
  const b = CELL * Math.SQRT2
  const c = CELL * Math.sqrt(5)
  const mask: [number, number, number][] = [
    [-1, 0, a], [0, -1, a], [-1, -1, b], [1, -1, b],
    [-2, -1, c], [-1, -2, c], [1, -2, c], [2, -1, c],
  ]
  for (let i = 0; i < heights.length; i++) distance[i] = inside(heights[i]) ? 1e3 : 0

  const relax = (ix: number, iz: number, sign: number) => {
    const i = iz * GRID + ix
    if (!inside(heights[i])) return
    for (const [dx, dz, cost] of mask) {
      const nx = ix + dx * sign
      const nz = iz + dz * sign
      if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue
      const n = nz * GRID + nx
      const reach = inside(heights[n])
        ? distance[n] + cost
        : (cost * heights[i]) / (heights[i] - heights[n])
      if (reach < distance[i]) distance[i] = reach
    }
  }
  for (let iz = 0; iz < GRID; iz++) for (let ix = 0; ix < GRID; ix++) relax(ix, iz, 1)
  for (let iz = GRID - 1; iz >= 0; iz--)
    for (let ix = GRID - 1; ix >= 0; ix--) relax(ix, iz, -1)
  return distance
}
