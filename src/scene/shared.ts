import * as THREE from 'three'
import type { Biome } from '@/terrain/biomes'
import type { World } from '@/terrain/world'

/** Uniform objects every material references, so one write reaches them all. */
export function createSharedUniforms() {
  return {
    uSkyTop: { value: new THREE.Color() },
    uSkyBottom: { value: new THREE.Color() },
    uResolution: { value: new THREE.Vector2(1, 1) },
    /** View distances where the mist begins and ends. */
    uFog: { value: new THREE.Vector2(60, 120) },
    /** Grows from 0 to 1 when a new terrain appears. */
    uRise: { value: 0 },
    /** 1 while mist hides the change from one terrain to the next. */
    uVeil: { value: 1 },
    /** Seconds since the arrival at the summit, 0 when not celebrating. */
    uCheer: { value: 0 },
    uTime: { value: 0 },
    /** Finished fraction of the route. */
    uProgress: { value: 0 },
    uRouteLength: { value: 1 },
    /** Position of the marker, which is also the centre of the view. */
    uHead: { value: new THREE.Vector3() },
    uPath: { value: new THREE.Color() },
    /** Multiplied into anything the sun does not reach. */
    uShadow: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    /** Distance between the camera and the current position. */
    uDistance: { value: 50 },
  }
}

export type SharedUniforms = ReturnType<typeof createSharedUniforms>

const LIGHT_SHADOW = new THREE.Color('#a9b4c4')
const DARK_SHADOW = new THREE.Color('#8f93a8')

export function applyWorld(
  uniforms: SharedUniforms,
  { biome, route }: World,
  sun: readonly number[],
) {
  uniforms.uRouteLength.value = route.length
  uniforms.uPath.value.set(biome.scene.path)
  uniforms.uShadow.value.copy(biome.scheme === 'light' ? LIGHT_SHADOW : DARK_SHADOW)
  uniforms.uSun.value.fromArray(sun)
}

const skyColor = new THREE.Color()

/** Blends the sky towards the biome's colours. `amount` 1 applies them fully. */
export function blendSky(uniforms: SharedUniforms, { scene }: Biome, amount: number) {
  uniforms.uSkyTop.value.lerp(skyColor.set(scene.skyTop), amount)
  uniforms.uSkyBottom.value.lerp(skyColor.set(scene.skyBottom), amount)
}

/** Publishes the state of the current frame to every material. */
export function applyFrame(
  uniforms: SharedUniforms,
  frame: {
    progress: number
    head: THREE.Vector3
    rise: number
    veil: number
    cheer: number
    distance: number
    delta: number
  },
  gl: THREE.WebGLRenderer,
) {
  uniforms.uProgress.value = frame.progress
  uniforms.uHead.value.copy(frame.head)
  uniforms.uRise.value = frame.rise
  uniforms.uVeil.value = frame.veil
  uniforms.uCheer.value = frame.cheer
  uniforms.uDistance.value = frame.distance
  uniforms.uTime.value += frame.delta
  uniforms.uFog.value.set(frame.distance + 14, frame.distance + 78)
  gl.getDrawingBufferSize(uniforms.uResolution.value)
}

/** Keeps the trail and its markers legible when the camera moves away. */
export const zoomScale = (distance: number) => THREE.MathUtils.clamp(distance / 37, 0.8, 3.4)

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
export const prefersReducedMotion = () => reducedMotion.matches
