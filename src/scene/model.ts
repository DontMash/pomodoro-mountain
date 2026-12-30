import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Vec3 = [number, number, number]

interface Placement {
  /** Centre of the part's base. */
  at?: Vec3
  /** Euler angles in radians. */
  turn?: Vec3
  scale?: Vec3
}

/** Collects simple coloured shapes and merges them into one geometry. */
export class Model {
  private parts: THREE.BufferGeometry[] = []

  add(shape: THREE.BufferGeometry, color: string, { at, turn, scale }: Placement = {}) {
    const part = shape.index ? shape.toNonIndexed() : shape
    if (scale) part.scale(...scale)
    if (turn) part.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)))
    if (at) part.translate(...at)
    part.computeVertexNormals()
    const { r, g, b } = new THREE.Color(color)
    const count = part.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
    part.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    part.deleteAttribute('uv')
    this.parts.push(part)
    return this
  }

  box([w, h, d]: Vec3, color: string, placement?: Placement) {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, placement)
  }

  /** A column, cone or frustum with a flat number of sides. */
  column([top, bottom, h]: Vec3, sides: number, color: string, placement?: Placement) {
    const shape = new THREE.CylinderGeometry(top, bottom, h, sides)
    return this.add(shape.translate(0, h / 2, 0), color, placement)
  }

  stone(radius: number, color: string, placement?: Placement) {
    return this.add(new THREE.DodecahedronGeometry(radius, 0), color, placement)
  }

  dome(radius: number, color: string, placement?: Placement) {
    const shape = new THREE.SphereGeometry(radius, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)
    return this.add(shape, color, placement)
  }

  /** A gabled roof or tent whose ridge runs along x. */
  gable([w, h, d]: Vec3, color: string, placement?: Placement) {
    const side = new THREE.Shape([
      new THREE.Vector2(-d / 2, 0),
      new THREE.Vector2(d / 2, 0),
      new THREE.Vector2(0, h),
    ])
    const shape = new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: false })
    return this.add(shape.translate(0, 0, -w / 2).rotateY(Math.PI / 2), color, placement)
  }

  palm(height: number, trunk: string, leaves: string, [x, y, z]: Vec3, lean = 0.12) {
    this.column([0.05, 0.09, height], 5, trunk, { at: [x, y, z], turn: [0, 0, lean] })
    const top: Vec3 = [x - Math.sin(lean) * height, y + Math.cos(lean) * height, z]
    for (let i = 0; i < 6; i++) {
      this.add(new THREE.ConeGeometry(0.13, 0.85, 3).translate(0, 0.42, 0), leaves, {
        scale: [1, 1, 0.3],
        turn: [0, (i / 6) * Math.PI * 2, 0],
      })
      // Fold each leaf outwards around the crown.
      const leaf = this.parts[this.parts.length - 1]
      const angle = (i / 6) * Math.PI * 2
      const axis = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
      leaf.applyMatrix4(new THREE.Matrix4().makeRotationAxis(axis, 1.95 - (i % 2) * 0.25))
      leaf.translate(...top)
      leaf.computeVertexNormals()
    }
    return this
  }

  build() {
    return mergeGeometries(this.parts)
  }
}
