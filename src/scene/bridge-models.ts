import { Color } from 'three'
import type { Biome } from '@/terrain/biomes'
import { pointOnRoute, type Bridge } from '@/terrain/route'
import type { World } from '@/terrain/world'
import { Model } from './model'

const WIDTH = 1.3
const RAIL = 0.42
/** How far the deck reaches onto the ground at both ends. */
const OVERLAP = 0.35

/**
 * Builds a bridge under its part of the route: along x from the start, with
 * the start of the deck as the origin.
 */
export function createBridgeGeometry(world: World, bridge: Bridge) {
  const { route, biome } = world
  const at = (t: number) =>
    pointOnRoute(route, bridge.start + (bridge.end - bridge.start) * t, { x: 0, y: 0, z: 0 })
  const start = at(0)
  const end = at(1)
  const length = Math.hypot(end.x - start.x, end.z - start.z)
  /** Height of the deck above the origin, continued straight past its ends. */
  const deck = (x: number) => at(Math.max(0, Math.min(1, x / length))).y - start.y - 0.03

  const model = new Model()
  const { wood, plank, stone } = colorsOf(biome)
  const from = -OVERLAP
  const to = length + OVERLAP
  /** A beam between two points of the bridge's side view. */
  const beam = (
    [x0, y0]: [number, number],
    [x1, y1]: [number, number],
    thickness: number,
    depth: number,
    color: string,
    z = 0,
  ) => {
    const span = Math.hypot(x1 - x0, y1 - y0)
    model.box([span + 0.02, thickness, depth], color, {
      at: [(x0 + x1) / 2, (y0 + y1) / 2 - thickness / 2, z],
      turn: [0, 0, Math.atan2(y1 - y0, x1 - x0)],
    })
  }

  const planks = Math.round((to - from) / 0.3)
  const step = (to - from) / planks
  for (let i = 0; i < planks; i++) {
    const x0 = from + i * step
    beam([x0 + 0.02, deck(x0)], [x0 + step - 0.02, deck(x0 + step)], 0.09, WIDTH, plank[i % 2])
  }

  const posts = Math.max(2, Math.round((to - from) / 0.75))
  for (const side of [-1, 1]) {
    const z = (side * (WIDTH - 0.08)) / 2
    for (let i = 0; i <= posts; i++) {
      const x = from + 0.05 + ((to - from - 0.1) * i) / posts
      model.box([0.08, RAIL, 0.08], wood, { at: [x, deck(x), z] })
      if (i === 0) continue
      const before = from + 0.05 + ((to - from - 0.1) * (i - 1)) / posts
      beam([before, deck(before) + RAIL], [x, deck(x) + RAIL], 0.07, 0.07, wood, z)
    }
  }

  // Footings hide the ends of the deck in the ground.
  for (const x of [from + 0.15, to - 0.15]) {
    model.box([0.5, 0.8, WIDTH + 0.12], stone, { at: [x, deck(x) - 0.88, 0] })
  }
  return model.build()
}

function colorsOf({ scene: { stops } }: Biome) {
  const mixed = (amount: number) =>
    `#${new Color(stops.roof).lerp(new Color(stops.wall), amount).getHexString()}`
  return { wood: stops.roof, plank: [mixed(0.3), mixed(0.42)], stone: stops.stone }
}
