import { HALF, sampleHeight, type GridPoint } from './heightfield'
import { angleDelta, clamp, lerp, smoothstep } from './math'
import { pointOnRoute, type Route } from './route'

const KEYS = 80
const DIRECTIONS = 48
const TURN = (Math.PI * 2) / DIRECTIONS

/** Ground closer than this never covers the marker. */
const MARKER_REACH = 3.2

/** Vertical field of view in degrees. */
export const CAMERA_FOV = 40

/**
 * Elevation angle (radians) and distance of the camera along the route: a wide
 * view of the mountain at the start, close during the climb, and a panorama
 * from the summit.
 */
export function cameraPose(progress: number) {
  const close = smoothstep(0.02, 0.42, progress) - 0.6 * smoothstep(0.86, 1, progress)
  return { pitch: lerp(0.35, 0.58, close), distance: lerp(60, 40, close) }
}

/** Directions of the camera, evenly spaced along the route. */
export interface CameraRail {
  /** Unwrapped compass angles. */
  azimuths: Float32Array
  /** Lowest elevation angles from which no terrain blocks the view. */
  pitches: Float32Array
}

/** How much ground blocks the line of sight, in accumulated world units. */
export function occlusion(
  heights: Float32Array,
  target: { x: number; y: number; z: number },
  azimuth: number,
  { pitch, distance }: { pitch: number; distance: number },
) {
  const horizontal = Math.cos(pitch)
  const dx = Math.cos(azimuth) * horizontal
  const dz = Math.sin(azimuth) * horizontal
  const dy = Math.sin(pitch)
  let blocked = 0
  for (let step = 1.5; step < distance; step += 0.8) {
    const x = target.x + dx * step
    const z = target.z + dz * step
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) break
    // The marker is drawn in front of the ground around it. Further away, terrain
    // must not reach its lower edge.
    const from = target.y + (step < MARKER_REACH ? 0.35 : -0.6)
    const above = sampleHeight(heights, x, z) - (from + dy * step)
    if (above > 0) blocked += above
  }
  return blocked
}

/**
 * Plans how the camera turns around the route. For every point it weighs a
 * clear line of sight against a steady turn, and prefers views where the
 * summit rises behind the current position.
 */
export function createCameraRail(
  heights: Float32Array,
  route: Route,
  highest: GridPoint,
): CameraRail {
  const target = { x: 0, y: 0, z: 0 }
  const view = new Float64Array(KEYS * DIRECTIONS)
  for (let k = 0; k < KEYS; k++) {
    pointOnRoute(route, k / (KEYS - 1), target)
    const pose = cameraPose(k / (KEYS - 1))
    const awayX = target.x - highest.x
    const awayZ = target.z - highest.z
    const away = Math.atan2(awayZ, awayX)
    const pull = clamp(Math.hypot(awayX, awayZ) / 12, 0, 1)
    for (let d = 0; d < DIRECTIONS; d++) {
      const azimuth = d * TURN
      const facing = 1 - Math.cos(angleDelta(away, azimuth))
      view[k * DIRECTIONS + d] =
        viewCost(occlusion(heights, target, azimuth, pose)) + facing * pull * 1.6
    }
  }

  // Dynamic programme over (point, direction) with a cost for turning.
  const best = view.slice()
  const from = new Int16Array(KEYS * DIRECTIONS)
  for (let k = 1; k < KEYS; k++) {
    for (let d = 0; d < DIRECTIONS; d++) {
      let cheapest = Infinity
      for (let p = 0; p < DIRECTIONS; p++) {
        const turn = angleDelta(p * TURN, d * TURN) / TURN
        const cost = best[(k - 1) * DIRECTIONS + p] + turn * turn * 0.35
        if (cost < cheapest) {
          cheapest = cost
          from[k * DIRECTIONS + d] = p
        }
      }
      best[k * DIRECTIONS + d] += cheapest
    }
  }

  let direction = 0
  for (let d = 1; d < DIRECTIONS; d++) {
    const row = (KEYS - 1) * DIRECTIONS
    if (best[row + d] < best[row + direction]) direction = d
  }
  const directions = new Int16Array(KEYS)
  for (let k = KEYS - 1; k >= 0; k--) {
    directions[k] = direction
    direction = from[k * DIRECTIONS + direction]
  }

  let angles = new Float32Array(KEYS)
  angles[0] = directions[0] * TURN
  for (let k = 1; k < KEYS; k++) {
    angles[k] = angles[k - 1] + angleDelta(directions[k - 1] * TURN, directions[k] * TURN)
  }
  for (let pass = 0; pass < 10; pass++) {
    angles = angles.map(
      (a, k, all) =>
        (all[Math.max(0, k - 1)] + 2 * a + all[Math.min(KEYS - 1, k + 1)]) / 4,
    )
  }
  return { azimuths: angles, pitches: clearPitches(heights, route, angles) }
}

/** Even a small obstacle hides part of the marker, more terrain hides it all. */
const viewCost = (blocked: number) => (blocked > 0.02 ? 1.5 : 0) + Math.min(blocked, 12) * 4

/** How high the camera has to rise to see over whatever is in the way. */
export function clearPitches(heights: Float32Array, route: Route, azimuths: Float32Array) {
  const target = { x: 0, y: 0, z: 0 }
  const needed = azimuths.map((azimuth, k) => {
    pointOnRoute(route, k / (KEYS - 1), target)
    const { distance } = cameraPose(k / (KEYS - 1))
    let pitch = 0.3
    while (pitch < 1.15 && occlusion(heights, target, azimuth, { pitch, distance }) > 0.01) pitch += 0.05
    return pitch
  })
  // Rising early and sinking late keeps the movement calm.
  let pitches = needed.map((_, k) => Math.max(...needed.subarray(Math.max(0, k - 3), k + 4)))
  for (let pass = 0; pass < 6; pass++) {
    pitches = pitches.map(
      (p, k, all) =>
        (all[Math.max(0, k - 1)] + 2 * p + all[Math.min(KEYS - 1, k + 1)]) / 4,
    )
  }
  return pitches
}

function along(values: Float32Array, progress: number) {
  const s = clamp(progress, 0, 1) * (values.length - 1)
  const i = Math.min(values.length - 2, Math.floor(s))
  return lerp(values[i], values[i + 1], s - i)
}

export const azimuthAt = (rail: CameraRail, progress: number) => along(rail.azimuths, progress)

/** The wanted elevation angle, or a higher one if terrain is in the way. */
export const pitchAt = (rail: CameraRail, progress: number, wanted: number) =>
  Math.max(wanted, along(rail.pitches, progress))

/** Elevation angle of the camera that shows the whole route. */
export const OVERVIEW_PITCH = 0.9

/** The direction from which terrain hides the least of the whole route. */
export function createOverviewAzimuth(
  heights: Float32Array,
  route: Route,
  highest: GridPoint,
) {
  const target = { x: 0, y: 0, z: 0 }
  pointOnRoute(route, 0, target)
  // All else being equal, look from the shore towards the summit.
  const away = Math.atan2(target.z - highest.z, target.x - highest.x)
  let best = away
  let lowest = Infinity
  for (let d = 0; d < 32; d++) {
    const azimuth = away + (d / 32) * Math.PI * 2
    let cost = (1 - Math.cos(azimuth - away)) * 3
    for (let s = 0; s <= 30; s++) {
      pointOnRoute(route, s / 30, target)
      const hidden = occlusion(heights, target, azimuth, { pitch: OVERVIEW_PITCH, distance: 40 })
      cost += Math.min(hidden, 3)
    }
    if (cost < lowest) {
      lowest = cost
      best = azimuth
    }
  }
  return best
}

export interface View {
  center: { x: number; y: number; z: number }
  distance: number
}

/**
 * The closest view from a given direction that contains the whole route and
 * the flag on its summit. `tanX` and `tanY` are half the opening angles.
 */
export function fitRoute(
  { points }: Route,
  azimuth: number,
  pitch: number,
  tanX: number,
  tanY: number,
): View {
  const sinA = Math.sin(azimuth)
  const cosA = Math.cos(azimuth)
  const sinP = Math.sin(pitch)
  const cosP = Math.cos(pitch)
  let left = -Infinity
  let right = -Infinity
  let top = -Infinity
  let bottom = -Infinity
  let depth = 0
  let count = 0
  const last = points.length - 3
  const include = (px: number, py: number, pz: number) => {
    // Camera axes: x to the right, y up, z towards the viewer.
    const x = px * sinA - pz * cosA
    const y = -px * sinP * cosA + py * cosP - pz * sinP * sinA
    const z = px * cosA * cosP + py * sinP + pz * sinA * cosP
    right = Math.max(right, x + tanX * z)
    left = Math.max(left, -x + tanX * z)
    top = Math.max(top, y + tanY * z)
    bottom = Math.max(bottom, -y + tanY * z)
    depth += z
    count++
  }
  for (let i = 0; i <= last; i += 12) include(points[i], points[i + 1], points[i + 2])
  include(points[last], points[last + 1] + FLAG_HEIGHT, points[last + 2])

  const x = (right - left) / 2
  const y = (top - bottom) / 2
  const z = depth / count
  const viewer = Math.max((right + left) / (2 * tanX), (top + bottom) / (2 * tanY))
  return {
    center: {
      x: x * sinA - y * sinP * cosA + z * cosA * cosP,
      y: y * cosP + z * sinP,
      z: -x * cosA - y * sinP * sinA + z * sinA * cosP,
    },
    distance: viewer - z,
  }
}

/** Room for the summit flag at overview scale, in world units. */
const FLAG_HEIGHT = 7
