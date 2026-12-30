import { useMemo } from 'react'
import * as THREE from 'three'
import { SAND_WIDTH } from '@/terrain/biomes'
import type { Landscape } from '@/terrain/landscape'
import {
  createLandGeometry,
  createProps,
  createRiverGeometry,
  createWaterGeometry,
} from './geometry'
import { landShader, propShader, riverShader, skyShader, waterShader } from './shaders'
import type { SharedUniforms } from './shared'
import { useDispose } from './use-dispose'

interface Props {
  landscape: Landscape
  shared: SharedUniforms
}

export function Sky({ shared }: { shared: SharedUniforms }) {
  const geometry = useMemo(
    () =>
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
    [],
  )
  const material = useMemo(
    () => new THREE.ShaderMaterial({ ...skyShader, uniforms: { ...shared }, depthWrite: false }),
    [shared],
  )
  useDispose(geometry, material)
  return (
    <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />
  )
}

export function Land({ landscape, shared }: Props) {
  const { world } = landscape
  const geometry = useMemo(() => createLandGeometry(landscape), [landscape])
  const material = useMemo(() => {
    const { scene, scheme } = world.biome
    return new THREE.ShaderMaterial({
      ...landShader,
      uniforms: {
        ...shared,
        uBands: { value: scene.bands.map((color) => new THREE.Color(color)) },
        uBandStops: { value: new THREE.Vector4(...scene.bandStops) },
        uSteep: { value: new THREE.Color(scene.steep) },
        uContour: { value: new THREE.Color(scene.contour) },
        uSummit: { value: world.highest.y },
        uSand: { value: SAND_WIDTH },
        uGlow: { value: scheme === 'light' ? 0.24 : 0.36 },
      },
    })
  }, [world, shared])
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

export function Water({ landscape, shared }: Props) {
  const { world } = landscape
  const geometry = useMemo(() => createWaterGeometry(landscape), [landscape])
  const material = useMemo(() => {
    const { scene, scheme } = world.biome
    return new THREE.ShaderMaterial({
      ...waterShader,
      uniforms: {
        ...shared,
        uShallow: { value: new THREE.Color(scene.waterShallow) },
        uDeep: { value: new THREE.Color(scene.waterDeep) },
        uLine: { value: new THREE.Color(scene.waterLine) },
        uGlow: { value: scheme === 'light' ? 0.18 : 0.28 },
      },
    })
  }, [world, shared])
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

export function Rivers({ landscape, shared }: Props) {
  const geometry = useMemo(() => createRiverGeometry(landscape), [landscape])
  const material = useMemo(() => {
    const { waterShallow, waterDeep, waterLine } = landscape.world.biome.scene
    return new THREE.ShaderMaterial({
      ...riverShader,
      side: THREE.DoubleSide,
      uniforms: {
        ...shared,
        uShallow: { value: new THREE.Color(waterShallow) },
        uDeep: { value: new THREE.Color(waterDeep) },
        uLine: { value: new THREE.Color(waterLine) },
      },
    })
  }, [landscape, shared])
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

export function Scenery({ landscape, shared }: Props) {
  const mesh = useMemo(() => {
    const { geometry, matrices } = createProps(landscape)
    const material = new THREE.ShaderMaterial({
      ...propShader,
      uniforms: {
        ...shared,
        uColor: { value: new THREE.Color(landscape.world.biome.scene.props.color) },
      },
    })
    const instances = new THREE.InstancedMesh(geometry, material, matrices.length)
    matrices.forEach((matrix, i) => instances.setMatrixAt(i, matrix))
    instances.frustumCulled = false
    return instances
  }, [landscape, shared])
  useDispose(mesh, mesh.geometry, mesh.material as THREE.Material)
  return <primitive object={mesh} />
}
