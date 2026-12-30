import { Canvas } from '@react-three/fiber'
import { useLayoutEffect, useState } from 'react'
import { CAMERA_FOV } from '@/terrain/camera-rail'
import type { Landscape } from '@/terrain/landscape'
import { Bridges } from './Bridges'
import { Celebration } from './Celebration'
import { Rig } from './Rig'
import { applyWorld, createSharedUniforms } from './shared'
import { Stops } from './Stops'
import { Land, Rivers, Scenery, Sky, Water } from './Terrain'
import { Trail } from './Trail'

interface Props {
  landscape: Landscape
}

/** Loaded lazily, so the timer is usable before three.js arrives. */
export default function Scene(props: Props) {
  return (
    <Canvas
      flat
      frameloop="never"
      dpr={[1, 2]}
      camera={{ fov: CAMERA_FOV, near: 1, far: 400 }}
      gl={{ antialias: true, powerPreference: 'low-power' }}
    >
      <Contents {...props} />
    </Canvas>
  )
}

function Contents({ landscape }: Props) {
  const [shared] = useState(createSharedUniforms)
  const { world, surface } = landscape

  useLayoutEffect(() => applyWorld(shared, world, surface.sun), [shared, world, surface])

  return (
    <>
      <Rig world={world} shared={shared} />
      <Sky shared={shared} />
      <Land landscape={landscape} shared={shared} />
      <Water landscape={landscape} shared={shared} />
      <Rivers landscape={landscape} shared={shared} />
      <Scenery landscape={landscape} shared={shared} />
      <Bridges world={world} shared={shared} />
      <Stops world={world} shared={shared} />
      <Trail world={world} shared={shared} />
      <Celebration world={world} shared={shared} />
    </>
  )
}
