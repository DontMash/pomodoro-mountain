import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Biome } from '@/terrain/biomes'
import type { Stop } from '@/terrain/stops'
import type { World } from '@/terrain/world'
import { stopShader } from './shaders'
import { zoomScale, type SharedUniforms } from './shared'
import { createStopGeometry } from './stop-models'
import { useDispose } from './use-dispose'

interface Props {
  world: World
  shared: SharedUniforms
}

/** The points of interest where the breaks take place. */
export function Stops({ world: { biome, stops }, shared }: Props) {
  const group = useRef<THREE.Group>(null)
  const material = useMemo(
    () => new THREE.ShaderMaterial({ ...stopShader, uniforms: { ...shared } }),
    [shared],
  )
  useDispose(material)

  useFrame(() => {
    // From afar they grow a little, though less than the trail does.
    const scale = THREE.MathUtils.clamp(0.55 + 0.45 * zoomScale(shared.uDistance.value), 1, 1.3)
    group.current?.children.forEach((stop) => stop.scale.setScalar(scale))
  })

  return (
    <group ref={group}>
      {stops.map((stop, i) => (
        <StopModel key={i} stop={stop} biome={biome} material={material} />
      ))}
    </group>
  )
}

interface ModelProps {
  stop: Stop
  biome: Biome
  material: THREE.Material
}

function StopModel({ stop: { kind, x, y, z, turn }, biome, material }: ModelProps) {
  const geometry = useMemo(() => createStopGeometry(kind, biome), [kind, biome])
  useDispose(geometry)
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[x, y, z]}
      rotation-y={turn}
      frustumCulled={false}
    />
  )
}
