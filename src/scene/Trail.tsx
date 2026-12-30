import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { World } from '@/terrain/world'
import { createRouteGeometry, createWaypointGeometry } from './geometry'
import { routeShader, waypointShader } from './shaders'
import { prefersReducedMotion, zoomScale, type SharedUniforms } from './shared'
import { useDispose } from './use-dispose'

/** Radii in world units before `zoomScale`: the line with its outline, and the dots. */
const RADIUS = 0.276
const DOT_RADIUS = 0.1

interface Props {
  world: World
  shared: SharedUniforms
}

/** The route: finished and upcoming parts, its waypoints, marker and flag. */
export function Trail({ world, shared }: Props) {
  const line = useMemo(() => createRouteGeometry(world), [world])
  const discs = useMemo(() => createWaypointGeometry(world), [world])
  const { lineMaterial, discMaterial } = useMemo(() => {
    const { pathCasing, contour, bands } = world.biome.scene
    const colors = {
      uCasing: { value: new THREE.Color(pathCasing) },
      uAhead: { value: new THREE.Color(contour).lerp(new THREE.Color(bands[1]), 0.2) },
    }
    return {
      lineMaterial: new THREE.ShaderMaterial({
        ...routeShader,
        uniforms: {
          ...shared,
          ...colors,
          uDots: { value: Math.round(world.route.length / 1.25) },
          uRadius: { value: RADIUS },
          uDotRadius: { value: DOT_RADIUS },
          uBias: { value: 0 },
        },
      }),
      discMaterial: new THREE.ShaderMaterial({
        ...waypointShader,
        uniforms: {
          ...shared,
          ...colors,
          uScale: { value: 1 },
          uLift: { value: 0 },
          uBias: { value: 0 },
        },
      }),
    }
  }, [world, shared])
  useDispose(line, discs, lineMaterial, discMaterial)

  const lineMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null)
  const discMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null)
  useFrame(() => {
    if (!lineMesh.current || !discMesh.current) return
    const scale = zoomScale(shared.uDistance.value)
    const { uRadius, uDotRadius, uBias } = lineMesh.current.material.uniforms
    uRadius.value = RADIUS * scale
    uDotRadius.value = DOT_RADIUS * scale
    uBias.value = 0.3 * scale
    const disc = discMesh.current.material.uniforms
    disc.uScale.value = scale
    disc.uLift.value = uRadius.value
    // Discs stand upright, so they need more room to clear the ground.
    disc.uBias.value = 1.4 * scale
  })

  return (
    <>
      <mesh ref={lineMesh} geometry={line} material={lineMaterial} frustumCulled={false} />
      <mesh ref={discMesh} geometry={discs} material={discMaterial} frustumCulled={false} />
      <Marker world={world} shared={shared} />
      <SummitFlag world={world} shared={shared} />
    </>
  )
}

/** The current position. */
function Marker({ world, shared }: Props) {
  const group = useRef<THREE.Group>(null)
  const { path, pathCasing } = world.biome.scene

  useFrame(({ camera }) => {
    if (!group.current) return
    const { position } = group.current
    position.copy(shared.uHead.value)
    // Its lower half would sink into the ground. Moved towards the camera it
    // looks the same, stays clear of that, and still hides behind mountains.
    const scale = zoomScale(shared.uDistance.value)
    const closer = Math.min(0.5, (2.2 * scale) / position.distanceTo(camera.position))
    position.lerp(camera.position, closer)
    group.current.scale.setScalar(scale * (1 - closer))
    // Both parts are flat discs, turned towards the camera.
    group.current.quaternion.copy(camera.quaternion)
  })

  return (
    <group ref={group}>
      <mesh renderOrder={11}>
        <circleGeometry args={[0.82, 48]} />
        <meshBasicMaterial color={pathCasing} depthWrite={false} />
      </mesh>
      <mesh renderOrder={12}>
        <circleGeometry args={[0.58, 48]} />
        <meshBasicMaterial color={path} depthWrite={false} />
      </mesh>
    </group>
  )
}

const POLE = 3.4

/** Marks the destination. On arrival it takes on the trail's colour. */
function SummitFlag({ world, shared }: Props) {
  const group = useRef<THREE.Group>(null)
  const cloth = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.MeshBasicMaterial>(null)
  const reached = useRef(0)
  const { path, contour } = world.biome.scene

  const pennant = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.lineTo(1.7, -0.5)
    shape.lineTo(0, -1)
    return new THREE.ShapeGeometry(shape)
  }, [])
  useDispose(pennant)
  const colors = useMemo(
    () => ({ waiting: new THREE.Color(contour), reached: new THREE.Color(path) }),
    [contour, path],
  )

  useFrame(({ camera }, delta) => {
    if (!group.current || !cloth.current) return
    const { x, y, z } = world.highest
    group.current.position.set(x, y * shared.uRise.value, z)
    group.current.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z)
    const size = zoomScale(shared.uDistance.value) * (1 - shared.uVeil.value)
    group.current.scale.setScalar(Math.max(size, 1e-3))

    const goal = shared.uProgress.value > 0.998 ? 1 : 0
    const step = Math.min(delta, 0.1) / 0.8
    reached.current = prefersReducedMotion()
      ? goal
      : THREE.MathUtils.clamp(reached.current + (goal ? step : -step), 0, 1)
    cloth.current.scale.setScalar(1 + 0.5 * Math.sin(Math.PI * reached.current))
    material.current?.color.lerpColors(colors.waiting, colors.reached, reached.current)
  })

  return (
    <group ref={group}>
      <mesh position={[0, POLE / 2, 0]}>
        <cylinderGeometry args={[0.06, 0.06, POLE, 6]} />
        <meshBasicMaterial color={contour} />
      </mesh>
      <mesh ref={cloth} geometry={pennant} position={[0, POLE, 0]}>
        <meshBasicMaterial ref={material} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
