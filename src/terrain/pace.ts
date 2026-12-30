import { clamp } from './math'

/** World units to walk per minute of focus. */
const PACE = 2
/** A shorter route would hardly get from the start to the summit. */
const MIN_LENGTH = 60
/** Hardly any landscape has room for a longer route. */
const MAX_LENGTH = 300
/** Closer together, the stops would get in each other's way. */
const MIN_ROUND = 10

/**
 * Distance to walk in each round, in world units. It grows with the focus time
 * for as long as the landscape has room for the whole route.
 */
export function roundDistance(focus: number, rounds: number) {
  const least = Math.max(MIN_LENGTH, MIN_ROUND * rounds)
  return clamp(focus * PACE * rounds, least, MAX_LENGTH) / rounds
}
