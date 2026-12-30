import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createRng } from '@/terrain/rng'
import type { World } from '@/terrain/world'
import { confettiShader } from './shaders'
import { zoomScale, type SharedUniforms } from './shared'
import { useDispose } from './use-dispose'

/** Position above the summit and start time of each burst. */
const BURSTS = [
  { at: [0, 2.5, 0], delay: 0.1, pieces: 220, force: 17 },
  { at: [-6, 6.5, 2], delay: 0.7, pieces: 130, force: 13 },
  { at: [6.5, 8, -1], delay: 1.2, pieces: 130, force: 13 },
  { at: [1, 11, -4], delay: 1.9, pieces: 150, force: 14 },
  { at: [-7.5, 9, -3], delay: 2.7, pieces: 130, force: 13 },
  { at: [5, 6, 4], delay: 3.3, pieces: 130, force: 13 },
  { at: [0, 10, 0], delay: 4.1, pieces: 240, force: 18 },
] as const

/** Bursts of confetti in the biome's colours. Costs nothing until they start. */
export function Celebration({ world, shared }: { world: World; shared: SharedUniforms }) {
  const mesh = useRef<THREE.Mesh>(null)

  const geometry = useMemo(() => {
    const rng = createRng('celebration', 'confetti')
    const bursts: number[] = []
    const velocities: number[] = []
    const looks: number[] = []
    for (const { at, delay, pieces, force } of BURSTS) {
      for (let i = 0; i < pieces; i++) {
        // Even directions on a sphere, slightly favouring the way up.
        const up = rng.range(-0.75, 1)
        const angle = rng.range(0, Math.PI * 2)
        const flat = Math.sqrt(1 - up * up)
        const speed = force * Math.cbrt(rng.range(0.15, 1))
        bursts.push(...at, delay)
        velocities.push(Math.cos(angle) * flat * speed, up * speed + 3, Math.sin(angle) * flat * speed)
        looks.push(rng.range(0.6, 1.25), rng.next(), rng.int(0, 3))
      }
    }
    const quad = new THREE.PlaneGeometry(1, 1)
    const instanced = new THREE.InstancedBufferGeometry()
    instanced.index = quad.index
    instanced.setAttribute('position', quad.getAttribute('position'))
    const attribute = (values: number[], size: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(values), size)
    instanced.setAttribute('aBurst', attribute(bursts, 4))
    instanced.setAttribute('aVelocity', attribute(velocities, 3))
    instanced.setAttribute('aLook', attribute(looks, 3))
    return instanced
  }, [])

  const material = useMemo(() => {
    const { path, pathCasing, waterShallow, stops } = world.biome.scene
    return new THREE.ShaderMaterial({
      ...confettiShader,
      side: THREE.DoubleSide,
      uniforms: {
        ...shared,
        uSize: { value: 0.5 },
        uColors: {
          value: [path, path, world.biome.scheme === 'light' ? pathCasing : stops.wall, waterShallow].map(
            (color) => new THREE.Color(color),
          ),
        },
      },
    })
  }, [world, shared])
  useDispose(geometry, material)

  useFrame(() => {
    if (!mesh.current) return
    mesh.current.visible = shared.uCheer.value > 0
    mesh.current.scale.setScalar(zoomScale(shared.uDistance.value) / 1.4)
    const { uniforms } = mesh.current.material as THREE.ShaderMaterial
    uniforms.uSize.value = 0.42 * zoomScale(shared.uDistance.value)
  })

  const { x, y, z } = world.highest
  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      position={[x, y, z]}
      frustumCulled={false}
      visible={false}
      renderOrder={20}
    />
  )
}
