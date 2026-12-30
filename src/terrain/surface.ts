import { SAND_WIDTH, type PropKind } from './biomes'
import { blur } from './grid-filters'
import { CELL, GRID, HALF, WATER_LEVEL, gridToWorld } from './heightfield'
import { bakeLight, gridIndex, type BakedLight } from './light'
import { createRng } from './rng'
import { ROUTE_SAMPLES } from './route'
import { STOP_RADIUS } from './stops'
import { paintMinimap } from './minimap'
import type { World } from './world'

/** Scenery items as x, y, z, turn, width, height and sunlight. */
export const PROP_STRIDE = 7

/**
 * Everything the renderer needs beyond the world itself, as plain arrays that
 * a worker can hand over without copying.
 */
export interface Surface {
  sun: BakedLight['sun']
  normals: Float32Array
  sunlight: Float32Array
  openness: Float32Array
  /** How steep the ground is, from 0 to 1, slightly smoothed. */
  steepness: Float32Array
  /** Distance to the route (3D) and its progress there, two values per vertex. */
  route: Float32Array
  landIndex: Uint32Array
  waterIndex: Uint32Array
  props: Float32Array
  /** RGBA pixels, `MINIMAP_SIZE` squared. */
  minimap: Uint8ClampedArray<ArrayBuffer>
}

export function createSurface(world: World): Surface {
  const { heights, routeField } = world
  const light = bakeLight(world)
  const route = new Float32Array(GRID * GRID * 2)
  const { points } = world.route
  for (let i = 0; i < GRID * GRID; i++) {
    // Height counts too: the ground far below a bridge is not close to it.
    const s = Math.round(routeField.progress[i] * (ROUTE_SAMPLES - 1))
    route[i * 2] = Math.hypot(routeField.distance[i], points[s * 3 + 1] - Math.max(0, heights[i]))
    route[i * 2 + 1] = routeField.progress[i]
  }
  // Taken from the normals directly, bare rock would get jagged edges.
  const steepness = blur(
    heights.map((_, i) => 1 - light.normals[i * 3 + 1]),
    2,
  )

  // The water is opaque, so its bed never needs drawing.
  const bed = WATER_LEVEL - 0.6
  const cell = (pick: typeof Math.max, i: number) =>
    pick(heights[i], heights[i + 1], heights[i + GRID], heights[i + GRID + 1])

  return {
    ...light,
    route,
    steepness,
    landIndex: gridTriangles(
      (i) => cell(Math.max, i) > bed,
      (i) => followsCrest(heights, i),
    ),
    waterIndex: gridTriangles((i) => cell(Math.min, i) <= WATER_LEVEL),
    props: placeProps(world, light),
    minimap: paintMinimap(world),
  }
}

/**
 * Whether the ground bends less along the diagonal from vertex `i` than along
 * the other one of its cell. Split across a sharp ridge, every cell would cut a
 * notch into it, and the ridge would look like a saw. The heights of the corners
 * alone do not tell, as a ridge may also descend along its crest.
 */
function followsCrest(heights: Float32Array, i: number) {
  const bend = (vertex: number, step: number) =>
    Math.abs(heights[vertex - step] - 2 * heights[vertex] + heights[vertex + step])
  const along = bend(i, GRID + 1) + bend(i + GRID + 1, GRID + 1)
  const across = bend(i + 1, GRID - 1) + bend(i + GRID, GRID - 1)
  return along < across
}

/**
 * Triangles for the grid cells that pass `keep` and lie inside the mist. Cells
 * that pass `turn` are split along the diagonal from their first vertex.
 */
function gridTriangles(
  keep: (i: number) => boolean,
  turn: (i: number) => boolean = () => false,
) {
  const indices = new Uint32Array((GRID - 1) * (GRID - 1) * 6)
  const limit = (HALF + CELL) ** 2
  let count = 0
  for (let iz = 0; iz < GRID - 1; iz++) {
    const z = gridToWorld(iz)
    for (let ix = 0; ix < GRID - 1; ix++) {
      const x = gridToWorld(ix)
      const i = iz * GRID + ix
      if (x * x + z * z > limit || !keep(i)) continue
      const [a, b, c, d] = [i, i + 1, i + GRID, i + GRID + 1]
      indices.set(turn(i) ? [a, c, d, a, d, b] : [a, c, b, b, c, d], count)
      count += 6
    }
  }
  return indices.slice(0, count)
}

const LONERS: PropKind[] = ['boulder', 'floe']

/** Small scenery, kept away from the route and the stops so that nothing hides them. */
function placeProps(world: World, light: BakedLight) {
  const { heights, shore, rivers, routeField, stops, biome, highest } = world
  const { kind, density, upTo } = biome.scene.props
  const rng = createRng(world.seed, 'props')
  const afloat = kind === 'floe'
  const props: number[] = []

  // Groves gather around random centres instead of covering everything.
  const groves = Math.round((afloat ? 46 : 130) * density)
  for (let g = 0; g < groves; g++) {
    const angle = rng.range(0, Math.PI * 2)
    const radius = Math.sqrt(rng.next()) * HALF * 0.86
    const cx = Math.cos(angle) * radius
    const cz = Math.sin(angle) * radius
    const spread = rng.range(1.6, 5.5)
    const members = LONERS.includes(kind) ? rng.int(1, 5) : rng.int(5, 20)

    for (let n = 0; n < members; n++) {
      const a = rng.range(0, Math.PI * 2)
      const r = Math.sqrt(rng.next()) * spread
      const width = rng.range(0.6, 1.25)
      const height = afloat ? width : width * rng.range(0.85, 1.25)
      const turn = rng.range(0, Math.PI * 2)
      const x = cx + Math.cos(a) * r
      const z = cz + Math.sin(a) * r
      if (x * x + z * z > (HALF * 0.9) ** 2) continue
      const i = gridIndex(x, z)
      if (routeField.distance[i] < (afloat ? 2.6 : 1.7)) continue
      if (afloat) {
        if (shore[i] < 1.6) continue
      } else {
        const steep = light.normals[i * 3 + 1] < 0.76
        if (rivers.gap[i] < 0.5) continue
        if (stops.some((stop) => Math.hypot(stop.x - x, stop.z - z) < STOP_RADIUS * 1.8)) continue
        if (shore[i] > -SAND_WIDTH || heights[i] > highest.y * upTo || steep) continue
      }
      props.push(x, afloat ? 0.02 : heights[i], z, turn, width, height, light.sunlight[i])
    }
  }
  return new Float32Array(props)
}
