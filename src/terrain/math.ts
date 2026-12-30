export const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Hermite step from 0 at `from` to 1 at `to`. `from` may exceed `to`. */
export function smoothstep(from: number, to: number, v: number) {
  const t = clamp((v - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Signed shortest rotation from angle `a` to angle `b`. */
export function angleDelta(a: number, b: number) {
  const d = (b - a) % (Math.PI * 2)
  return d > Math.PI
    ? d - Math.PI * 2
    : d < -Math.PI
      ? d + Math.PI * 2
      : d
}
