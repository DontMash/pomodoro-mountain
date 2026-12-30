import type { BiomeId } from './biomes'
import { createSurface, type Surface } from './surface'
import { createWorld, type World } from './world'

export interface LandscapeRequest {
  seed: string
  biome: BiomeId
  /** The route has a stop at the end of every round but the last. */
  rounds: number
}

/** A world together with everything needed to draw it. */
export interface Landscape {
  world: World
  surface: Surface
}

export function createLandscape({ seed, biome, rounds }: LandscapeRequest): Landscape {
  const world = createWorld(seed, biome, rounds)
  return { world, surface: createSurface(world) }
}
