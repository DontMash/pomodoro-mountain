import { describe, expect, it } from 'vitest'
import { BIOME_IDS } from './biomes'
import { sampleHeight } from './heightfield'
import { ROUTE_SAMPLES } from './route'
import { createWorld, type World } from './world'

describe('createWorld', () => {
  it('is reproducible, and different seeds differ', () => {
    const a = createWorld('same', 'alpine', 4, 25)
    const c = createWorld('other', 'alpine', 4, 25)
    // Generated from scratch again, after another world took the cached place.
    const b = createWorld('same', 'alpine', 4, 25)
    expect(b.heights).toEqual(a.heights)
    expect(b.route).toEqual(a.route)
    expect(b.stops).toEqual(a.stops)
    expect(b.peak).toBe(a.peak)
    expect(c.heights).not.toEqual(a.heights)
  })

  // With this seed, each biome once began its route on another side of the mountain.
  describe.each(BIOME_IDS.filter((id) => id !== 'alpine'))('in %s instead of alpine', (biome) => {
    const seed = 'quiet-ridge-100'
    const alpine = createWorld(seed, 'alpine', 4, 25)
    const other = createWorld(seed, biome, 4, 25)
    const xz = (points: Float32Array) =>
      Array.from({ length: points.length / 3 }, (_, i) => [points[i * 3], points[i * 3 + 2]])

    it('keeps the land, the water and the rivers in place', () => {
      expect(other.landform).toBe(alpine.landform)
      expect([other.peak, other.origin]).toEqual([alpine.peak, alpine.origin])
      expect(other.lowest).toEqual(alpine.lowest)
      // Only the beds of the rivers may reach the water level elsewhere.
      const moved = other.heights.filter((h, i) => h > 0 !== alpine.heights[i] > 0)
      expect(moved.length).toBeLessThan(20)
      expect(other.rivers.list.map(({ points }) => xz(points))).toEqual(
        alpine.rivers.list.map(({ points }) => xz(points)),
      )
    })

    it('keeps the route, the stops and the camera', () => {
      expect([other.start.x, other.start.z]).toEqual([alpine.start.x, alpine.start.z])
      expect(other.route.bridges).toHaveLength(alpine.route.bridges.length)
      const way = xz(alpine.route.points)
      const astray = xz(other.route.points).map(([x, z]) =>
        Math.min(...way.map(([ax, az]) => Math.hypot(ax - x, az - z))),
      )
      // Only the rim of a crater makes the way bend a little, at its very end.
      expect(Math.max(...astray)).toBeLessThan(1.6)
      const places = (world: World) => world.stops.map(({ x, z, turn }) => [x, z, turn])
      expect(places(other)).toEqual(places(alpine))
      expect(other.overviewAzimuth).toBe(alpine.overviewAzimuth)
      expect(other.cameraRail.azimuths).toEqual(alpine.cameraRail.azimuths)
    })

    it('forms the ground in its own way', () => {
      expect(other.heights).not.toEqual(alpine.heights)
    })
  })

  it('only plans another route when the rounds change', () => {
    const four = createWorld('same', 'alpine', 4, 25)
    const six = createWorld('same', 'alpine', 6, 25)
    expect(six.rivers).toEqual(four.rivers)
    expect(six.start).toEqual(four.start)
    expect(six.highest.index).toBe(four.highest.index)
    expect(six.shore).toEqual(four.shore)
    expect(six.route.points).not.toEqual(four.route.points)
    // Cached parts must not carry over what an earlier route did to the ground.
    expect(createWorld('same', 'alpine', 4, 25).heights).toEqual(four.heights)
  })

  it('leads further on the same terrain when the rounds get longer', () => {
    const [short, usual, long] = [15, 25, 50].map((distance) =>
      createWorld('same', 'alpine', 4, distance),
    )
    expect(usual.route.length).toBeGreaterThan(short.route.length * 1.1)
    expect(long.route.length).toBeGreaterThan(usual.route.length * 1.3)
    expect(long.start).toEqual(short.start)
    expect(long.rivers).toEqual(short.rivers)
  })

  // Every plan of the usual length steps into a river here.
  it('looks further until a route stays out of the rivers', () => {
    const { route, rivers } = createWorld('alpine-16', 'alpine', 4, 75)
    const wet = Array.from({ length: ROUTE_SAMPLES }, (_, s) => s).filter((s) => {
      const at = s / (ROUTE_SAMPLES - 1)
      const onBridge = route.bridges.some(({ start, end }) => at > start - 0.006 && at < end + 0.006)
      return !onBridge && sampleHeight(rivers.gap, route.points[s * 3], route.points[s * 3 + 2]) < -0.1
    })
    expect(wet).toEqual([])
  })

  // Legs of the usual length do not fit into this landscape.
  it.each([
    [4, 25],
    [4, 50],
    [12, 10],
  ])('finds a winding route for the default seed, %i rounds of %i', (rounds, distance) => {
    const { route } = createWorld('first-light', 'alpine', rounds, distance)
    expect(route.length).toBeGreaterThan(rounds * distance * 0.8)
  })
})
