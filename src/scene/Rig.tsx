import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { LEAVE_MS, useLandscape } from '@/store/landscape'
import { useLibrary } from '@/store/library'
import { useTimer } from '@/store/timer'
import { roundsDone } from '@/store/timer-machine'
import { useView } from '@/store/view'
import {
  CAMERA_FOV,
  OVERVIEW_PITCH,
  azimuthAt,
  cameraPose,
  fitRoute,
  pitchAt,
} from '@/terrain/camera-rail'
import { sampleHeight } from '@/terrain/heightfield'
import { angleDelta, clamp, lerp, smoothstep } from '@/terrain/math'
import { pointOnRoute, routeProgress } from '@/terrain/route'
import type { World } from '@/terrain/world'
import {
  applyFrame,
  blendSky,
  prefersReducedMotion,
  zoomScale,
  type SharedUniforms,
} from './shared'

/** Pose of the camera while resting at a point of interest. */
const REST = { pitch: 0.46, distance: 25 }
const ZOOM_RANGE = [0.55, 1.6] as const
/** Seconds a new terrain takes to rise from the mist. */
const RISE_TIME = 1.4
/** Radians the camera travels around the summit while celebrating. */
const VICTORY_TURN = 1.4
/** Frame interval while only the water moves, in ms. Saves battery. */
const CALM_INTERVAL = 1000 / 24

interface Props {
  world: World
  shared: SharedUniforms
}

const { damp } = THREE.MathUtils

// Reused every frame.
const target = new THREE.Vector3()
const head = new THREE.Vector3()
const center = new THREE.Vector3()
const right = new THREE.Vector3()
const up = new THREE.Vector3()

const sameTerrain = (a: World, b: World) => a.seed === b.seed && a.biome.id === b.biome.id

/**
 * Drives everything that moves. The camera looks at the current position on
 * the route, or at the whole route in the overview. The cursor only shifts
 * where it looks from, unless that is turned off. When the setup changes the
 * route, the marker is on the new one at once, and the camera catches up.
 */
export function Rig({ world, shared }: Props) {
  const advance = useThree((state) => state.advance)
  const element = useThree((state) => state.gl.domElement)

  const cursor = useRef({ x: 0, y: 0 })
  const zoom = useRef(1)
  const busyUntil = useRef(0)
  const rigRef = useRef({
    started: false,
    /** The world in the latest frame. */
    world,
    progress: 0,
    /** What the camera looks at, and how far that is from where it should look. */
    target: new THREE.Vector3(),
    lag: new THREE.Vector3(),
    azimuth: 0,
    pitch: 0,
    distance: 0,
    panX: 0,
    panY: 0,
    coveredX: 0,
    coveredY: 0,
    /** Blend between following the route (0) and the overview (1). */
    overview: 0,
    /** Blend towards the close view of a point of interest. */
    rest: 0,
    /** How far the terrain has risen, before easing. */
    risen: 0,
    cheer: 0,
  })

  useEffect(() => {
    const wake = () => {
      busyUntil.current = performance.now() + 400
    }
    const onPointerMove = (event: PointerEvent) => {
      cursor.current.x = (event.clientX / innerWidth) * 2 - 1
      cursor.current.y = 1 - (event.clientY / innerHeight) * 2
      if (useLibrary.getState().followPointer) wake()
    }
    const recentre = () => {
      cursor.current = { x: 0, y: 0 }
      wake()
    }
    const onPointerUp = (event: PointerEvent) => {
      // A lifted finger leaves no cursor behind.
      if (event.pointerType !== 'mouse') recentre()
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const step = Math.exp(clamp(event.deltaY, -120, 120) * 0.0012)
      zoom.current = clamp(zoom.current * step, ...ZOOM_RANGE)
      wake()
    }
    addEventListener('pointermove', onPointerMove)
    addEventListener('pointerup', onPointerUp)
    addEventListener('pointercancel', recentre)
    document.documentElement.addEventListener('pointerleave', recentre)
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      removeEventListener('pointermove', onPointerMove)
      removeEventListener('pointerup', onPointerUp)
      removeEventListener('pointercancel', recentre)
      document.documentElement.removeEventListener('pointerleave', recentre)
      element.removeEventListener('wheel', onWheel)
    }
  }, [element])

  // Full frame rate while something settles, a calm one otherwise. The canvas
  // uses `frameloop="never"`, so this loop alone decides when to draw.
  useEffect(() => {
    let request = 0
    let last = 0
    const loop = (time: number) => {
      request = requestAnimationFrame(loop)
      const calm = prefersReducedMotion() ? 250 : CALM_INTERVAL
      const interval = performance.now() < busyUntil.current ? 0 : calm
      if (time - last < interval - 2) return
      last = time
      advance(time / 1000)
    }
    request = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(request)
  }, [advance])

  // Negative priority: runs before the trail and marker read these values.
  useFrame(({ camera, gl, size }, frameTime) => {
    const rig = rigRef.current
    const still = prefersReducedMotion()
    const delta = Math.min(frameTime, 0.1)
    const first = !rig.started
    rig.started = true
    const rerouted = rig.world !== world && sameTerrain(rig.world, world)
    rig.world = world

    let moving = false
    /** Moves a value towards its goal, and notes whether it is still on its way. */
    const ease = (from: number, to: number, rate: number, tolerance: number) => {
      if (first || still || Math.abs(to - from) < tolerance) return to
      moving = true
      return damp(from, to, rate, delta)
    }

    const { timer, celebrating } = useTimer.getState()
    const position = routeProgress(world.route, roundsDone(timer, Date.now()))
    const { overview, covered } = useView.getState()
    const follow = useLibrary.getState().followPointer && !still
    const leaving = useLandscape.getState().pending !== null

    rig.progress = rerouted ? position : ease(rig.progress, position, 2.6, 1e-5)
    rig.rest = ease(rig.rest, timer.phase === 'shortBreak' ? 1 : 0, 2.4, 1e-3)
    rig.overview = ease(rig.overview, overview ? 1 : 0, 3.4, 1e-3)
    rig.panX = ease(rig.panX, follow ? cursor.current.x : 0, 3, 1e-3)
    rig.panY = ease(rig.panY, follow ? cursor.current.y : 0, 3, 1e-3)
    rig.coveredX = ease(rig.coveredX, covered.right - covered.left, 5, 0.3)
    rig.coveredY = ease(rig.coveredY, covered.bottom, 5, 0.3)

    const risen = rig.risen + (leaving ? -delta / (LEAVE_MS / 1000) : delta / RISE_TIME)
    rig.risen = still ? 1 : clamp(risen, 0, 1)
    if (rig.risen !== clamp(risen, 0, 1) || (rig.risen > 0 && rig.risen < 1)) moving = true
    const rise = 1 - (1 - rig.risen) ** 4
    blendSky(shared, world.biome, first || still ? 1 : 1 - Math.exp(-5 * delta))

    // The celebration waits until the marker has arrived.
    if (!celebrating) rig.cheer = 0
    else if (rig.progress > 0.998 && !still) {
      rig.cheer += delta
      moving = true
    }
    const turn = VICTORY_TURN * smoothstep(0, 9, rig.cheer)

    // Following the route
    const pose = cameraPose(rig.progress)
    // Narrow screens step back, to show about as much terrain as wide ones.
    const narrow = Math.max(1, Math.sqrt(size.height / size.width))
    const followDistance = lerp(pose.distance, REST.distance, rig.rest) * narrow
    const followPitch = pitchAt(
      world.cameraRail,
      rig.progress,
      lerp(pose.pitch, REST.pitch, rig.rest),
    )
    const followAzimuth = azimuthAt(world.cameraRail, rig.progress) + turn
    pointOnRoute(world.route, rig.progress, target)

    // Overview, fitted to the part of the window that the interface leaves free
    const tanY = Math.tan((CAMERA_FOV * Math.PI) / 360)
    const free = {
      x: (size.width - covered.left - covered.right) / size.height,
      y: (size.height - covered.bottom) / size.height,
    }
    const whole = fitRoute(
      world.route,
      world.overviewAzimuth,
      OVERVIEW_PITCH,
      tanY * free.x * 0.84,
      tanY * free.y * 0.78,
    )

    const o = rig.overview
    const wantedAzimuth =
      followAzimuth + angleDelta(followAzimuth, world.overviewAzimuth) * o
    const wantedPitch = lerp(followPitch, OVERVIEW_PITCH, o)
    const wantedDistance = lerp(followDistance, whole.distance, o) * zoom.current
    rig.azimuth += ease(0, angleDelta(rig.azimuth, wantedAzimuth), 2, 1e-3)
    rig.pitch = ease(rig.pitch, wantedPitch, 6, 1e-3)
    rig.distance = ease(rig.distance, wantedDistance, 6, 0.02)
    const { azimuth, pitch, distance } = rig

    // The marker floats just above the line.
    head.set(target.x, target.y * rise + 0.3 * zoomScale(distance), target.z)
    target.copy(head).lerp(center.copy(whole.center), o)
    if (rerouted && !still) {
      rig.lag.copy(rig.target).sub(target)
      moving = true
    } else {
      rig.lag.x = ease(rig.lag.x, 0, 2.6, 0.01)
      rig.lag.y = ease(rig.lag.y, 0, 2.6, 0.01)
      rig.lag.z = ease(rig.lag.z, 0, 2.6, 0.01)
    }
    target.add(rig.lag)
    rig.target.copy(target)

    const flat = Math.cos(pitch) * distance
    camera.position.set(
      target.x + Math.cos(azimuth) * flat,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.sin(azimuth) * flat,
    )
    camera.lookAt(target)
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    const sway = distance * lerp(1, 0.45, o)
    camera.position
      .addScaledVector(right, rig.panX * sway * 0.13)
      .addScaledVector(up, rig.panY * sway * 0.08)
    const floor = sampleHeight(world.heights, camera.position.x, camera.position.z) + 3
    camera.position.y = Math.max(camera.position.y, floor)
    // Looking back at the target keeps it centred, however the camera moved.
    camera.lookAt(target)

    const perspective = camera as THREE.PerspectiveCamera
    perspective.setViewOffset(
      size.width,
      size.height,
      rig.coveredX / 2,
      rig.coveredY / 2,
      size.width,
      size.height,
    )

    applyFrame(
      shared,
      {
        progress: rig.progress,
        head,
        rise,
        veil: 1 - smoothstep(0.1, 0.8, rise),
        cheer: rig.cheer,
        distance,
        delta: still ? 0 : delta,
      },
      gl,
    )
    if (moving && !still) busyUntil.current = performance.now() + 200
  }, -1)

  return null
}
