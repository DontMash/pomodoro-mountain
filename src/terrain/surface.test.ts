import { describe, expect, it } from 'vitest'
import { GRID, VISIBLE_RADIUS, gridToWorld } from './heightfield'
import { createSurface } from './surface'
import { createWorld } from './world'

const world = createWorld('same', 'alpine', 4, 25)
const CENTRE = (GRID - 1) / 2

/** Corners of each cell's two triangles, by the first vertex of the cell. */
function cellsOf(index: Uint32Array) {
  const cells = new Map<number, number[][]>()
  for (let t = 0; t < index.length; t += 3) {
    const triangle = [...index.subarray(t, t + 3)]
    const first =
      Math.min(...triangle.map((v) => Math.floor(v / GRID))) * GRID +
      Math.min(...triangle.map((v) => v % GRID))
    cells.set(first, [...(cells.get(first) ?? []), triangle])
  }
  return cells
}

describe('the triangles of the land', () => {
  // Both diagonals of the grid, as a cell can only be split along one of them.
  it.each([
    ['ridge', 1],
    ['ridge', -1],
    ['valley', 1],
    ['valley', -1],
  ])('follow a sharp %s in direction (1, %i)', (form, direction) => {
    const heightAt = (ix: number, iz: number) => {
      const aside = Math.abs(ix - CENTRE - (iz - CENTRE) * direction) * 0.1
      // It also descends along its length, like the ridges of a mountain.
      return 40 + iz * 0.05 + (form === 'ridge' ? -aside : aside)
    }
    const heights = world.heights.map((_, i) => heightAt(i % GRID, Math.floor(i / GRID)))
    const { landIndex } = createSurface({ ...world, heights })

    let notches = 0
    let checked = 0
    for (const [first, triangles] of cellsOf(landIndex)) {
      const ix = first % GRID
      const iz = Math.floor(first / GRID)
      if (Math.hypot(gridToWorld(ix), gridToWorld(iz)) > VISIBLE_RADIUS) continue
      // The edge both triangles share runs through the middle of the cell.
      const [a, b] = triangles[0].filter((v) => triangles[1].includes(v))
      const middle = (heights[a] + heights[b]) / 2
      if (Math.abs(middle - heightAt(ix + 0.5, iz + 0.5)) > 0.01) notches++
      checked++
    }
    expect(checked).toBeGreaterThan(50_000)
    expect(notches).toBe(0)
  })

  it('cover every cell once and face up, whichever way it is split', () => {
    const cells = cellsOf(createSurface(world).landIndex)
    const splits = new Set<number>()
    let flawed = 0
    for (const [first, triangles] of cells) {
      const corners = new Set(triangles.flat())
      const facingUp = triangles.every(([a, b, c]) => {
        const [ax, az, bx, bz, cx, cz] = [a, b, c].flatMap((v) => [v % GRID, Math.floor(v / GRID)])
        return (bz - az) * (cx - ax) - (bx - ax) * (cz - az) === 1
      })
      if (triangles.length !== 2 || corners.size !== 4 || !facingUp) flawed++
      splits.add(triangles.every((triangle) => triangle.includes(first)) ? 1 : -1)
    }
    expect(flawed).toBe(0)
    expect(splits.size).toBe(2)
  })
})
