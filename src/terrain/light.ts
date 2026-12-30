import { blur } from './grid-filters'
import { CELL, GRID, HALF, WATER_LEVEL } from './heightfield'
import { azimuthAt } from './camera-rail'
import { clamp } from './math'
import type { World } from './world'

export interface BakedLight {
  /** Unit vector towards the sun. */
  sun: readonly [number, number, number]
  normals: Float32Array
  /** 1 in full sunlight, 0 in full shadow. */
  sunlight: Float32Array
  /** 1 on ridges and open ground, lower in valleys. */
  openness: Float32Array
}

const SUN_ELEVATION = 0.62

/**
 * Computes all lighting once per world. Nothing moves except the camera, so
 * this replaces a shadow map that would be redrawn every frame.
 */
export function bakeLight(world: World): BakedLight {
  const surface = world.heights.map((h) => Math.max(h, WATER_LEVEL))
  // Light from the side of the average view keeps the relief readable.
  const azimuth = azimuthAt(world.cameraRail, 0.5) + 1.25
  const sun = [
    Math.cos(azimuth) * Math.cos(SUN_ELEVATION),
    Math.sin(SUN_ELEVATION),
    Math.sin(azimuth) * Math.cos(SUN_ELEVATION),
  ] as const

  return {
    sun,
    // Averaging hides the triangle grid along sharp edges.
    normals: computeNormals(blur(surface, 1)),
    sunlight: blur(castShadows(surface, sun, world.highest.y), 1),
    openness: computeOpenness(surface),
  }
}

function computeNormals(surface: Float32Array) {
  const normals = new Float32Array(surface.length * 3)
  for (let iz = 0, i = 0; iz < GRID; iz++) {
    const up = iz > 0 ? -GRID : 0
    const down = iz < GRID - 1 ? GRID : 0
    for (let ix = 0; ix < GRID; ix++, i++) {
      const left = ix > 0 ? -1 : 0
      const right = ix < GRID - 1 ? 1 : 0
      const dx = (surface[i + left] - surface[i + right]) / ((right - left) * CELL)
      const dz = (surface[i + up] - surface[i + down]) / (((down - up) / GRID) * CELL)
      const length = Math.sqrt(dx * dx + 1 + dz * dz)
      normals[i * 3] = dx / length
      normals[i * 3 + 1] = 1 / length
      normals[i * 3 + 2] = dz / length
    }
  }
  return normals
}

function castShadows(
  surface: Float32Array,
  sun: BakedLight['sun'],
  summit: number,
) {
  const sunlight = new Float32Array(surface.length).fill(1)
  const horizontal = Math.hypot(sun[0], sun[2])
  const stride = CELL * 2
  const stepX = ((sun[0] / horizontal) * stride) / CELL
  const stepZ = ((sun[2] / horizontal) * stride) / CELL
  const stepY = (sun[1] / horizontal) * stride

  for (let iz = 0, i = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++, i++) {
      let x = ix
      let z = iz
      let y = surface[i] + 0.1
      for (let step = 1; ; step++) {
        x += stepX
        z += stepZ
        y += stepY
        if (y > summit || x < 0 || z < 0 || x >= GRID - 1 || z >= GRID - 1) break
        // Rounding to the nearest vertex instead would leave jagged shadows.
        const j = (z | 0) * GRID + (x | 0)
        const fx = x - (x | 0)
        const fz = z - (z | 0)
        const near = surface[j] + (surface[j + 1] - surface[j]) * fx
        const far = surface[j + GRID] + (surface[j + GRID + 1] - surface[j + GRID]) * fx
        // The penumbra widens with the distance to whatever casts the shadow.
        const clearance = (y - near - (far - near) * fz) / (step * stride * 0.09)
        if (clearance < sunlight[i]) {
          sunlight[i] = Math.max(0, clearance)
          if (clearance <= 0) break
        }
      }
    }
  }
  return sunlight
}

function computeOpenness(surface: Float32Array) {
  const near = blur(surface, 4)
  const wide = blur(surface, 14)
  return surface.map((h, i) =>
    clamp(0.92 + (h - near[i]) * 0.16 + (h - wide[i]) * 0.045, 0.45, 1.12),
  )
}

/** Nearest grid index for a world position. */
export const gridIndex = (x: number, z: number) =>
  clamp(Math.round((z + HALF) / CELL), 0, GRID - 1) * GRID +
  clamp(Math.round((x + HALF) / CELL), 0, GRID - 1)

