import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { pointOnRoute, type Bridge } from '@/terrain/route'
import type { World } from '@/terrain/world'
import { createBridgeGeometry } from './bridge-models'
import { stopShader } from './shaders'
import { zoomScale, type SharedUniforms } from './shared'
import { useDispose } from './use-dispose'

interface Props {
  world: World
  shared: SharedUniforms
}

/** Carries the route over rivers. */
export function Bridges({ world, shared }: Props) {
  const group = useRef<THREE.Group>(null)
  const material = useMemo(
    () => new THREE.ShaderMaterial({ ...stopShader, uniforms: { ...shared } }),
    [shared],
  )
  useDispose(material)

  useFrame(() => {
    // The line gets thicker with distance. The deck has to stay wider than it.
    const width = Math.max(1, 0.35 + 0.6 * zoomScale(shared.uDistance.value))
    group.current?.children.forEach((bridge) => bridge.scale.setZ(width))
  })

  return (
    <group ref={group}>
      {world.route.bridges.map((bridge, i) => (
        <BridgeModel key={i} world={world} bridge={bridge} material={material} />
      ))}
    </group>
  )
}

interface ModelProps {
  world: World
  bridge: Bridge
  material: THREE.Material
}

function BridgeModel({ world, bridge, material }: ModelProps) {
  const geometry = useMemo(() => createBridgeGeometry(world, bridge), [world, bridge])
  useDispose(geometry)
  const start = pointOnRoute(world.route, bridge.start, { x: 0, y: 0, z: 0 })
  const end = pointOnRoute(world.route, bridge.end, { x: 0, y: 0, z: 0 })
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[start.x, start.y, start.z]}
      rotation-y={-Math.atan2(end.z - start.z, end.x - start.x)}
      frustumCulled={false}
    />
  )
}
