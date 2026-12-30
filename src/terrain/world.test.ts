import { describe, expect, it } from 'vitest'
import { createWorld } from './world'

describe('createWorld', () => {
  it('is reproducible, and different seeds differ', () => {
    const a = createWorld('same', 'alpine', 4)
    const c = createWorld('other', 'alpine', 4)
    // Generated from scratch again, after another world took the cached place.
    const b = createWorld('same', 'alpine', 4)
    expect(b.heights).toEqual(a.heights)
    expect(b.route).toEqual(a.route)
    expect(b.stops).toEqual(a.stops)
    expect(b.peak).toBe(a.peak)
    expect(c.heights).not.toEqual(a.heights)
  })

  it('keeps the layout when only the biome changes', () => {
    const alpine = createWorld('same', 'alpine', 4)
    const desert = createWorld('same', 'desert', 4)
    expect(desert.landform).toBe(alpine.landform)
    expect(desert.peak).toBe(alpine.peak)
    expect(desert.heights).not.toEqual(alpine.heights)
  })

  it('only plans another route when the rounds change', () => {
    const four = createWorld('same', 'alpine', 4)
    const six = createWorld('same', 'alpine', 6)
    expect(six.rivers).toEqual(four.rivers)
    expect(six.start).toEqual(four.start)
    expect(six.highest.index).toBe(four.highest.index)
    expect(six.shore).toEqual(four.shore)
    expect(six.route.points).not.toEqual(four.route.points)
    // Cached parts must not carry over what an earlier route did to the ground.
    expect(createWorld('same', 'alpine', 4).heights).toEqual(four.heights)
  })
})
