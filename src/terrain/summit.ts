import { CELL, GRID, HALF, gridToWorld, sampleHeight } from './heightfield'
import type { Track } from './route'

/** Length of the last stretch, within which a crater's rim may end the way. */
const LAST_STRETCH = 8
/** How far from the way its highest point may be to become the summit. */
const ASIDE = 1.5
/** Points over which the way bends towards the summit. */
const BEND = 16
/** Points to keep between the summit and whatever comes before it. */
const RUN_UP = 20
/** Radius of the ground that is raised together with the summit. */
const CROWN = 4

/**
 * Ends the way on the highest ground of its last stretch, and makes that the
 * summit. This only matters where a biome changes the top of the mountain: on
 * the rim of a crater rather than at its bottom. Raises the ground in place.
 */
export function endOnSummit(heights: Float32Array, track: Track): Track {
  const { marks, bridges } = track
  const first = Math.max(marks[marks.length - 2], ...bridges.map(({ to }) => to)) + RUN_UP
  let end = track.points.length - 1
  let highest = -Infinity
  for (let i = end, length = 0; i > first && length < LAST_STRETCH; i--) {
    const [x, z] = track.points[i]
    const h = sampleHeight(heights, x, z)
    if (h > highest) [end, highest] = [i, h]
    const [bx, bz] = track.points[i - 1]
    length += Math.hypot(x - bx, z - bz)
  }

  const [endX, endZ] = track.points[end]
  const top = highestAround(heights, endX, endZ)
  const x = gridToWorld(top % GRID)
  const z = gridToWorld(Math.floor(top / GRID))
  crown(heights, top)

  const points = track.points.slice(0, end + 1).map(([px, pz, count], i) => {
    const pull = Math.max(0, 1 - (end - i) / BEND) ** 2
    return [px + (x - endX) * pull, pz + (z - endZ) * pull, count]
  })
  return { points, marks: [...marks.slice(0, -1), end], bridges }
}

/** The highest vertex near a position. */
function highestAround(heights: Float32Array, x: number, z: number) {
  const cells = Math.ceil(ASIDE / CELL)
  const cx = Math.round((x + HALF) / CELL)
  const cz = Math.round((z + HALF) / CELL)
  let top = cz * GRID + cx
  for (let iz = cz - cells; iz <= cz + cells; iz++) {
    for (let ix = cx - cells; ix <= cx + cells; ix++) {
      if (Math.hypot(gridToWorld(ix) - x, gridToWorld(iz) - z) > ASIDE) continue
      if (heights[iz * GRID + ix] > heights[top]) top = iz * GRID + ix
    }
  }
  return top
}

/** Raises a vertex above all others, with a gentle slope around it. */
function crown(heights: Float32Array, top: number) {
  /** Share of the lift that a vertex gets, 1 at the top itself. */
  const share = (i: number) => {
    const dx = (i % GRID) - (top % GRID)
    const dz = Math.floor(i / GRID) - Math.floor(top / GRID)
    return Math.max(0, 1 - (Math.hypot(dx, dz) * CELL) / CROWN)
  }
  let lift = 0
  heights.forEach((h, i) => {
    if (i === top || h < heights[top]) return
    lift = Math.max(lift, (h - heights[top] + 0.05) / (1 - share(i)))
  })
  if (lift > 0) heights.forEach((_, i) => (heights[i] += lift * share(i)))
}
