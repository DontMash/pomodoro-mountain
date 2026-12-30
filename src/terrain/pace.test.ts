import { expect, it } from 'vitest'
import { roundDistance } from './pace'

it('makes longer rounds lead further', () => {
  expect(roundDistance(25, 4)).toBe(25)
  expect(roundDistance(50, 4)).toBe(50)
  expect(roundDistance(100, 1)).toBe(100)
})

it('keeps the whole route within what a landscape has room for', () => {
  expect(roundDistance(1, 1)).toBe(60)
  expect(roundDistance(5, 4) * 4).toBe(60)
  expect(roundDistance(180, 4) * 4).toBe(200)
  // Many stops need room, however short the rounds are.
  expect(roundDistance(1, 12)).toBe(10)
})
