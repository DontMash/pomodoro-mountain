import { clamp, lerp } from './math'

export type Point = number[]

/**
 * Redistributes points evenly along a polyline. Only the first `axes`
 * coordinates count as distance, any others are carried along.
 */
export function resample(points: Point[], count: number, axes = points[0].length) {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    let sum = 0
    for (let axis = 0; axis < axes; axis++) sum += (points[i][axis] - points[i - 1][axis]) ** 2
    lengths.push(lengths[i - 1] + Math.sqrt(sum))
  }
  const length = lengths[lengths.length - 1]
  const result: Point[] = []
  for (let i = 0, segment = 1; i < count; i++) {
    const target = (length * i) / (count - 1)
    while (segment < points.length - 1 && lengths[segment] < target) segment++
    const span = lengths[segment] - lengths[segment - 1] || 1
    const t = clamp((target - lengths[segment - 1]) / span, 0, 1)
    result.push(points[segment - 1].map((c, axis) => lerp(c, points[segment][axis], t)))
  }
  return { points: result, length }
}

/** Points about `spacing` apart. Both ends stay where they are. */
export function space(points: Point[], spacing: number, axes = points[0].length) {
  const { length } = resample(points, 2, axes)
  return resample(points, Math.max(2, Math.round(length / spacing) + 1), axes).points
}

/** Repeated [1 2 1] averaging. Both ends and all `fixed` points stay in place. */
export function smooth(points: Point[], passes: number, fixed?: (i: number) => boolean) {
  const free = points.map((_, i) => i > 0 && i < points.length - 1 && !fixed?.(i))
  const axes = points[0].map((_, axis) => {
    const values = Float64Array.from(points, (p) => p[axis])
    for (let pass = 0; pass < passes; pass++) {
      let before = values[0]
      for (let i = 1; i < values.length - 1; i++) {
        const value = values[i]
        if (free[i]) values[i] = (before + 2 * value + values[i + 1]) / 4
        before = value
      }
    }
    return values
  })
  return points.map((_, i) => axes.map((values) => values[i]))
}
