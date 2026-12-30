import * as THREE from 'three'
import type { PropKind } from '@/terrain/biomes'
import { GRID, WATER_LEVEL, gridToWorld } from '@/terrain/heightfield'
import type { Landscape } from '@/terrain/landscape'
import { gridIndex } from '@/terrain/light'
import { ROUTE_SAMPLES, pointOnRoute } from '@/terrain/route'
import { PROP_STRIDE } from '@/terrain/surface'
import type { World } from '@/terrain/world'

/** Attributes the land and the water share, one value per grid vertex. */
function surfaceGeometry({ world, surface }: Landscape, heightAt: (i: number) => number) {
  const positions = new Float32Array(GRID * GRID * 3)
  for (let i = 0; i < GRID * GRID; i++) {
    positions[i * 3] = gridToWorld(i % GRID)
    positions[i * 3 + 1] = heightAt(i)
    positions[i * 3 + 2] = gridToWorld(Math.floor(i / GRID))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aRoute', new THREE.BufferAttribute(surface.route, 2))
  geometry.setAttribute('aSunlight', new THREE.BufferAttribute(surface.sunlight, 1))
  geometry.setAttribute('aShore', new THREE.BufferAttribute(world.shore, 1))
  return geometry
}

export function createLandGeometry(landscape: Landscape) {
  const { world, surface } = landscape
  const geometry = surfaceGeometry(landscape, (i) => world.heights[i])
  geometry.setAttribute('normal', new THREE.BufferAttribute(surface.normals, 3))
  geometry.setAttribute('aSteepness', new THREE.BufferAttribute(surface.steepness, 1))
  geometry.setAttribute('aOpenness', new THREE.BufferAttribute(surface.openness, 1))
  geometry.setIndex(new THREE.BufferAttribute(surface.landIndex, 1))
  return geometry
}

export function createWaterGeometry(landscape: Landscape) {
  const geometry = surfaceGeometry(landscape, () => WATER_LEVEL)
  geometry.setIndex(new THREE.BufferAttribute(landscape.surface.waterIndex, 1))
  return geometry
}

/** Ribbons on the surface of all rivers. */
export function createRiverGeometry({ world, surface }: Landscape) {
  const positions: number[] = []
  /** Distance from the spring, offset from the middle, half width, slope. */
  const flow: number[] = []
  const sunlight: number[] = []
  const indices: number[] = []
  for (const { points, halfWidth } of world.rivers.list) {
    const last = halfWidth.length - 1
    let along = 0
    for (let p = 0; p <= last; p++) {
      const [x, y, z] = points.subarray(p * 3, p * 3 + 3)
      const a = Math.max(0, p - 1) * 3
      const b = Math.min(last, p + 1) * 3
      const dx = points[b] - points[a]
      const dz = points[b + 2] - points[a + 2]
      const run = Math.hypot(dx, dz) || 1
      if (p > 0) along += Math.hypot(x - points[p * 3 - 3], z - points[p * 3 - 1])
      const width = halfWidth[p]
      const sun = surface.sunlight[gridIndex(x, z)]
      for (const side of [-1, 1]) {
        const offset = side * (width + 0.05)
        positions.push(x - (dz / run) * offset, y, z + (dx / run) * offset)
        flow.push(along, offset, width, (points[a + 1] - points[b + 1]) / run)
        sunlight.push(sun)
      }
      const v = positions.length / 3 - 2
      if (p < last) indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4))
  geometry.setAttribute('aSunlight', new THREE.Float32BufferAttribute(sunlight, 1))
  geometry.setIndex(indices)
  return geometry
}

const TUBE_SIDES = 12

/**
 * A tube along the route. Vertices sit on the centre line and carry their
 * offset separately, so the shader can choose the thickness.
 */
export function createRouteGeometry({ route }: World) {
  const { points } = route
  const count = ROUTE_SAMPLES * TUBE_SIDES
  const positions = new Float32Array(count * 3)
  const offsets = new Float32Array(count * 3)
  const headings = new Float32Array(count * 3)
  const progress = new Float32Array(count)
  const indices: number[] = []

  const forward = new THREE.Vector3()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3()
  const offset = new THREE.Vector3()

  for (let s = 0; s < ROUTE_SAMPLES; s++) {
    const a = Math.max(0, s - 1) * 3
    const b = Math.min(ROUTE_SAMPLES - 1, s + 1) * 3
    forward
      .set(points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2])
      .normalize()
    side.set(-forward.z, 0, forward.x).normalize()
    up.crossVectors(side, forward)

    for (let k = 0; k < TUBE_SIDES; k++) {
      const angle = (k / TUBE_SIDES) * Math.PI * 2
      offset
        .copy(side)
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(up, Math.sin(angle))
      const v = s * TUBE_SIDES + k
      positions.set(points.subarray(s * 3, s * 3 + 3), v * 3)
      offset.toArray(offsets, v * 3)
      forward.toArray(headings, v * 3)
      progress[v] = s / (ROUTE_SAMPLES - 1)
      if (s < ROUTE_SAMPLES - 1) {
        const next = s * TUBE_SIDES + ((k + 1) % TUBE_SIDES)
        indices.push(v, v + TUBE_SIDES, next, next, v + TUBE_SIDES, next + TUBE_SIDES)
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 3))
  geometry.setAttribute('aForward', new THREE.BufferAttribute(headings, 3))
  geometry.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1))
  geometry.setIndex(indices)
  return geometry
}

/** Discs on the line, where it begins and beside every stop. They face the camera. */
export function createWaypointGeometry({ route, stops }: World) {
  // From the outline inwards, each layer a little closer to the camera.
  const layers = [
    { radius: 0.68, tint: 0 },
    { radius: 0.5, tint: 1 },
    { radius: 0.21, tint: 0 },
  ].map(({ radius, tint }, i) => {
    const shape = new THREE.CircleGeometry(radius, 40).translate(0, 0, i * 0.01).toNonIndexed()
    return { offsets: shape.getAttribute('position').array, tint }
  })
  const centers: number[] = []
  const offsets: number[] = []
  /** Position on the route, and which of the two colours. */
  const looks: number[] = []
  const at = { x: 0, y: 0, z: 0 }
  for (const progress of [0, ...stops.map((stop) => stop.progress)]) {
    pointOnRoute(route, progress, at)
    for (const layer of layers) {
      offsets.push(...layer.offsets)
      for (let i = 0; i < layer.offsets.length; i += 3) {
        centers.push(at.x, at.y, at.z)
        looks.push(progress, layer.tint)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(centers, 3))
  geometry.setAttribute('aOffset', new THREE.Float32BufferAttribute(offsets, 3))
  geometry.setAttribute('aLook', new THREE.Float32BufferAttribute(looks, 2))
  return geometry
}

function createPropShape(kind: PropKind) {
  switch (kind) {
    case 'conifer':
      return new THREE.ConeGeometry(0.34, 1.25, 6, 1).translate(0, 0.55, 0)
    case 'canopy':
      return new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.72, 1).translate(0, 0.3, 0)
    case 'boulder':
      return new THREE.DodecahedronGeometry(0.42, 0).scale(1, 0.75, 1)
    case 'floe':
      return new THREE.CylinderGeometry(0.95, 1, 0.22, 6)
  }
}

export function createProps({ world, surface }: Landscape) {
  const { props } = surface
  const matrices: THREE.Matrix4[] = []
  const sunlight: number[] = []
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const vertical = new THREE.Vector3(0, 1, 0)

  for (let i = 0; i < props.length; i += PROP_STRIDE) {
    const [x, y, z, turn, width, height, sun] = props.subarray(i, i + PROP_STRIDE)
    position.set(x, y, z)
    rotation.setFromAxisAngle(vertical, turn)
    scale.set(width, height, width)
    matrices.push(new THREE.Matrix4().compose(position, rotation, scale))
    sunlight.push(sun)
  }

  const shape = createPropShape(world.biome.scene.props.kind)
  const geometry = shape.index ? shape.toNonIndexed() : shape
  geometry.computeVertexNormals()
  geometry.setAttribute(
    'aSunlight',
    new THREE.InstancedBufferAttribute(new Float32Array(sunlight), 1),
  )
  return { geometry, matrices }
}
