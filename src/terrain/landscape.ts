import type { BiomeId } from './biomes'
import { createSurface, type Surface } from './surface'
import { createWorld, type World } from './world'

export interface LandscapeRequest {
  seed: string
  biome: BiomeId
  /** The route has a stop at the end of every round but the last. */
  rounds: number
  /** Distance to walk in each round, in world units. */
  distance: number
}

/** A world together with everything needed to draw it. */
export interface Landscape {
  world: World
  surface: Surface
}

export function createLandscape(request: LandscapeRequest): Landscape {
  const { seed, biome, rounds, distance } = request
  const world = createWorld(seed, biome, rounds, distance)
  return { world, surface: createSurface(world) }
}
