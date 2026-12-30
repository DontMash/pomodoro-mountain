import { SAND_WIDTH } from './biomes'
import { HALF, WORLD_SIZE, sampleHeight } from './heightfield'
import type { World } from './world'

/** Edge length of the painted map in pixels. */
export const MINIMAP_SIZE = 224

/** "#rrggbb" to its three channels, 0 to 255. */
function parseColor(hex: string) {
  const value = parseInt(hex.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255] as const
}

/** Paints the terrain from above, with the same tints as the 3D scene. */
export function paintMinimap({ heights, shore, rivers, biome, highest }: World) {
  const { bands, bandStops, waterShallow, waterDeep } = biome.scene
  const tints = bands.map(parseColor)
  const shallow = parseColor(waterShallow)
  const deep = parseColor(waterDeep)
  const pixels = new Uint8ClampedArray(MINIMAP_SIZE * MINIMAP_SIZE * 4)
  const step = WORLD_SIZE / MINIMAP_SIZE

  for (let py = 0, i = 0; py < MINIMAP_SIZE; py++) {
    const z = (py + 0.5) * step - HALF
    for (let px = 0; px < MINIMAP_SIZE; px++, i += 4) {
      const x = (px + 0.5) * step - HALF
      const h = sampleHeight(heights, x, z)
      const toShore = sampleHeight(shore, x, z)
      let tint = toShore < 2 ? shallow : deep
      let shade = 1
      if (h > 0) {
        const elevation = h / highest.y
        const band = bandStops.filter((stop) => elevation > stop).length
        tint = tints[band === 0 && toShore < -SAND_WIDTH ? 1 : band]
        const slope = h - sampleHeight(heights, x - step, z - step)
        shade = Math.min(1.12, Math.max(0.68, 0.98 + slope * 0.22))
      }
      pixels[i] = tint[0] * shade
      pixels[i + 1] = tint[1] * shade
      pixels[i + 2] = tint[2] * shade
      pixels[i + 3] = 255
    }
  }

  // Rivers would be too thin to show at this size, so they get a minimum width.
  for (const { points, halfWidth } of rivers.list) {
    for (let p = 0; p < halfWidth.length; p++) {
      const cx = (points[p * 3] + HALF) / step
      const cy = (points[p * 3 + 2] + HALF) / step
      const radius = Math.max(1.1, (halfWidth[p] / step) * 1.1)
      for (let y = Math.ceil(cy - radius); y <= cy + radius; y++) {
        for (let x = Math.ceil(cx - radius); x <= cx + radius; x++) {
          if ((x - cx) ** 2 + (y - cy) ** 2 > radius ** 2) continue
          if (x < 0 || y < 0 || x >= MINIMAP_SIZE || y >= MINIMAP_SIZE) continue
          pixels.set(shallow, (y * MINIMAP_SIZE + x) * 4)
        }
      }
    }
  }
  return pixels
}
