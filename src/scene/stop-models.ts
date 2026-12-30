import * as THREE from 'three'
import type { Biome, StopKind } from '@/terrain/biomes'
import { Model } from './model'

interface Colors {
  wall: string
  roof: string
  stone: string
  /** The trail's colour, for one small detail that ties the stop to it. */
  accent: string
  green: string
  water: string
}

const tower = (model: Model, { wall, roof, stone, accent }: Colors, height: number) => {
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    model.column([0.05, 0.07, height], 4, roof, { at: [x * 0.5, 0, z * 0.5], turn: [-z * 0.07, 0, x * 0.07] })
  }
  return model
    .box([1.25, 0.1, 1.25], stone, { at: [0, height * 0.55, 0] })
    .box([1.25, 0.1, 1.25], roof, { at: [0, height, 0] })
    .box([0.95, 0.55, 0.95], wall, { at: [0, height + 0.1, 0] })
    .box([0.5, 0.24, 0.04], accent, { at: [0, height + 0.26, 0.48] })
    .column([0, 0.98, 0.5], 4, roof, { at: [0, height + 0.65, 0], turn: [0, Math.PI / 4, 0] })
}

const MODELS: Record<StopKind, (model: Model, colors: Colors) => Model> = {
  hut: (m, { wall, roof, stone, accent }) =>
    m
      .box([2, 0.35, 1.45], stone)
      .box([1.85, 0.65, 1.3], wall, { at: [0, 0.35, 0] })
      .gable([2.2, 0.85, 1.75], roof, { at: [0, 1, 0] })
      .box([0.26, 0.6, 0.26], stone, { at: [0.55, 1.35, -0.25] })
      .box([0.34, 0.52, 0.05], accent, { at: [-0.45, 0.35, 0.66] })
      .box([0.34, 0.26, 0.05], roof, { at: [0.4, 0.58, 0.66] }),
  chapel: (m, { wall, roof, stone, accent }) =>
    m
      .box([1.7, 0.18, 1.2], stone)
      .box([1.2, 0.8, 0.95], wall, { at: [0.25, 0.18, 0] })
      .gable([1.3, 0.6, 1.2], roof, { at: [0.25, 0.98, 0] })
      .box([0.62, 1.7, 0.62], wall, { at: [-0.55, 0.18, 0] })
      .column([0, 0.52, 1], 4, roof, { at: [-0.55, 1.88, 0], turn: [0, Math.PI / 4, 0] })
      .box([0.24, 0.5, 0.05], accent, { at: [-0.55, 0.18, 0.31] }),
  cairn: (m, { roof, stone, wall, accent }) => {
    const layers = [0.85, 0.7, 0.56, 0.44, 0.32]
    let y = 0.2
    layers.forEach((radius, i) => {
      m.stone(radius, i % 2 ? wall : stone, { at: [i % 2 ? 0.05 : -0.05, y, 0], turn: [0, i * 1.1, 0], scale: [1, 0.5, 1] })
      y += radius * 0.62
    })
    return m
      .column([0.04, 0.05, 1.5], 5, roof, { at: [0, y - 0.6, 0] })
      .box([0.6, 0.3, 0.04], accent, { at: [0.32, y + 0.5, 0] })
  },
  lookout: (m, colors) => tower(m, colors, 1.5),
  cabin: (m, { wall, roof, stone, accent }) => {
    m.box([1.9, 0.16, 1.4], stone)
    for (let i = 0; i < 4; i++) {
      const lift = 0.16 + i * 0.19
      m.box([1.8, 0.17, 1.24], wall, { at: [0, lift, 0] })
    }
    return m
      .gable([2.1, 0.75, 1.7], roof, { at: [0, 0.92, 0] })
      .box([0.24, 0.6, 0.24], stone, { at: [-0.55, 1.2, -0.2] })
      .box([0.36, 0.3, 0.05], accent, { at: [0.42, 0.42, 0.63] })
      .box([0.32, 0.56, 0.05], roof, { at: [-0.35, 0.16, 0.63] })
  },
  camp: (m, { wall, roof, stone, accent }) => {
    m.gable([1.35, 0.95, 1.2], wall, { at: [-0.45, 0, -0.3], turn: [0, -1.1, 0] })
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      m.stone(0.13, stone, { at: [0.7 + Math.cos(a) * 0.36, 0.06, 0.55 + Math.sin(a) * 0.36] })
    }
    return m
      .column([0.07, 0.07, 0.6], 5, roof, { at: [0.45, 0.09, 0.55], turn: [0, 0, -Math.PI / 2] })
      .column([0, 0.2, 0.62], 5, accent, { at: [0.7, 0.05, 0.55] })
      .column([0, 0.12, 0.4], 5, accent, { at: [0.82, 0.05, 0.46], turn: [0.1, 0, -0.2] })
  },
  watchtower: (m, colors) => tower(m, colors, 2.1),
  stoneCircle: (m, { stone, roof, accent }) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const height = 0.95 + ((i * 5) % 4) * 0.18
      m.box([0.42, height, 0.22], i % 3 ? stone : roof, {
        at: [Math.cos(a) * 1.15, -0.05, Math.sin(a) * 1.15],
        turn: [0.06 * ((i % 3) - 1), Math.PI / 2 - a, 0.05 * ((i % 2) - 0.5)],
      })
    }
    return m.box([0.7, 0.3, 0.45], stone).stone(0.13, accent, { at: [0, 0.42, 0] })
  },
  oasis: (m, { roof, stone, green, water, accent }) => {
    m.column([1.2, 1.3, 0.1], 12, green).column([0.8, 0.8, 0.04], 12, water, { at: [0.1, 0.09, 0.15] })
    m.palm(1.7, roof, green, [-0.65, 0.05, -0.45], 0.2)
    m.palm(1.3, roof, green, [0.75, 0.05, -0.6], -0.22)
    return m
      .stone(0.2, stone, { at: [-0.8, 0.12, 0.5] })
      .stone(0.14, stone, { at: [-0.5, 0.1, 0.8] })
      .box([0.5, 0.05, 0.32], accent, { at: [0.95, 0.1, 0.55], turn: [0, 0.5, 0] })
  },
  nomadTent: (m, { wall, roof, stone, accent }) =>
    m
      .column([0.42, 1.2, 0.75], 6, wall)
      .column([0, 0.55, 0.5], 6, roof, { at: [0, 0.75, 0] })
      .column([0.03, 0.03, 0.45], 4, roof, { at: [0, 1.15, 0] })
      .box([0.5, 0.62, 0.3], roof, { at: [0, 0, 0.8], turn: [-0.35, 0, 0] })
      .box([0.7, 0.04, 0.6], accent, { at: [0, 0, 1.35] })
      .stone(0.16, stone, { at: [0.85, 0.08, 0.95] }),
  ruins: (m, { wall, stone, accent }) => {
    m.box([2.3, 0.16, 1.5], stone).box([2, 0.12, 1.25], wall, { at: [0, 0.16, 0] })
    const columns = [[-0.8, 1.35], [-0.27, 1.35], [0.27, 0.8], [0.8, 0.4]]
    for (const [x, height] of columns) {
      m.column([0.12, 0.14, height], 7, wall, { at: [x, 0.28, -0.4] })
    }
    return m
      .box([0.95, 0.2, 0.34], stone, { at: [-0.53, 1.63, -0.4] })
      .column([0.12, 0.13, 0.8], 7, wall, { at: [0.2, 0.42, 0.35], turn: [0, 0.5, Math.PI / 2] })
      .column([0.12, 0.14, 0.55], 7, wall, { at: [-0.8, 0.28, 0.35] })
      .stone(0.12, accent, { at: [-0.8, 0.93, 0.35] })
  },
  rockArch: (m, { stone, roof, accent }) =>
    m
      .add(new THREE.TorusGeometry(0.85, 0.36, 6, 8, Math.PI), stone, { at: [0, 0.35, 0], turn: [0, 0.1, 0.05] })
      .stone(0.62, stone, { at: [-0.9, 0.2, 0], scale: [1, 1.1, 1] })
      .stone(0.52, roof, { at: [0.95, 0.15, 0.05], scale: [1, 1.1, 1] })
      .stone(0.16, accent, { at: [0, 0.14, 0.4] }),
  igloo: (m, { wall, stone, roof, accent }) =>
    m
      .dome(1, wall)
      .add(new THREE.TorusGeometry(0.93, 0.03, 4, 14).rotateX(Math.PI / 2), stone, { at: [0, 0.36, 0] })
      .add(new THREE.TorusGeometry(0.7, 0.03, 4, 14).rotateX(Math.PI / 2), stone, { at: [0, 0.7, 0] })
      .add(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 10).rotateX(Math.PI / 2), wall, { at: [0, 0.08, 1] })
      .add(new THREE.CircleGeometry(0.29, 10), roof, { at: [0, 0.1, 1.36] })
      .column([0.03, 0.03, 0.9], 4, roof, { at: [-1.05, 0, 0.75] })
      .box([0.42, 0.24, 0.03], accent, { at: [-0.83, 0.64, 0.75] }),
  station: (m, { wall, roof, stone, accent }) => {
    for (const x of [-0.75, 0.75]) {
      for (const z of [-0.35, 0.35]) m.column([0.06, 0.06, 0.55], 5, roof, { at: [x, 0, z] })
    }
    return m
      .box([2.1, 0.75, 1], accent, { at: [0, 0.5, 0] })
      .box([2.2, 0.1, 1.1], wall, { at: [0, 1.25, 0] })
      .box([1.1, 0.24, 0.05], wall, { at: [-0.3, 0.8, 0.5] })
      .box([0.3, 0.52, 0.05], roof, { at: [0.72, 0.52, 0.5] })
      .dome(0.38, wall, { at: [-0.55, 1.35, 0] })
      .column([0.03, 0.04, 1.2], 4, roof, { at: [0.75, 1.35, 0] })
      .box([0.5, 0.04, 0.04], stone, { at: [0.75, 2.3, 0] })
  },
  inukshuk: (m, { stone, roof, accent }) =>
    m
      .box([0.34, 0.8, 0.36], stone, { at: [-0.32, 0, 0], turn: [0, 0.1, 0.04] })
      .box([0.36, 0.75, 0.36], roof, { at: [0.33, 0, 0], turn: [0, -0.1, -0.03] })
      .box([1.15, 0.26, 0.42], stone, { at: [0, 0.78, 0] })
      .box([0.62, 0.38, 0.4], roof, { at: [0.02, 1.04, 0] })
      .box([1.75, 0.24, 0.38], stone, { at: [0, 1.42, 0], turn: [0, 0.05, 0.03] })
      .box([0.4, 0.4, 0.36], stone, { at: [0, 1.66, 0] })
      .stone(0.14, accent, { at: [0.85, 0.1, 0.45] }),
  iceSpires: (m, { wall, stone, accent }) => {
    const spires = [[0, 0, 2.3, 0.42, 0], [-0.6, 0.15, 1.5, 0.34, 0.16], [0.6, 0.1, 1.7, 0.33, -0.15], [0.15, 0.6, 1, 0.28, 0], [-0.25, -0.55, 1.2, 0.3, 0.05]]
    spires.forEach(([x, z, height, radius, lean], i) => {
      m.column([0.03, radius, height], 5, i % 2 ? stone : wall, { at: [x, -0.05, z], turn: [0, 0, lean] })
    })
    return m.stone(0.15, accent, { at: [-0.75, 0.08, 0.7] })
  },
  hotSpring: (m, { wall, roof, stone, water, accent }) => {
    m.column([1.05, 1.15, 0.22], 12, stone).column([0.88, 0.88, 0.04], 12, water, { at: [0, 0.21, 0] })
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      m.stone(0.2 + (i % 3) * 0.05, i % 2 ? stone : roof, { at: [Math.cos(a) * 1.05, 0.2, Math.sin(a) * 1.05] })
    }
    return m
      .column([0.05, 0.05, 1.05], 4, roof, { at: [-0.85, 0.1, -0.85] })
      .box([0.3, 0.34, 0.3], accent, { at: [-0.85, 1, -0.85] })
      .column([0, 0.3, 0.2], 4, roof, { at: [-0.85, 1.34, -0.85], turn: [0, Math.PI / 4, 0] })
      .box([0.7, 0.08, 0.34], wall, { at: [0.3, 0.26, 1.05], turn: [0, 0.2, 0] })
  },
  obsidian: (m, { stone, roof, wall, accent }) => {
    const needles = [[0, 0, 2.2, 0.36, 0.05], [-0.55, 0.1, 1.5, 0.3, 0.22], [0.55, -0.1, 1.7, 0.3, -0.2], [0.35, 0.55, 0.95, 0.24, -0.1], [-0.3, -0.5, 1.2, 0.26, 0.08]]
    needles.forEach(([x, z, height, radius, lean], i) => {
      m.column([0.02, radius, height], 4, [roof, stone, wall][i % 3], { at: [x, -0.05, z], turn: [0.04, i, lean] })
    })
    return m.stone(0.15, accent, { at: [-0.6, 0.1, 0.75] })
  },
  observatory: (m, { wall, roof, stone, accent }) =>
    m
      .column([1.1, 1.2, 0.2], 10, stone)
      .column([0.85, 0.88, 0.95], 10, wall, { at: [0, 0.2, 0] })
      .column([0.95, 0.95, 0.1], 10, roof, { at: [0, 1.15, 0] })
      .dome(0.88, roof, { at: [0, 1.25, 0] })
      .box([0.28, 0.18, 0.95], accent, { at: [0, 1.62, 0.2], turn: [-0.75, 0, 0] })
      .box([0.32, 0.55, 0.05], roof, { at: [0, 0.2, 0.86] }),
  basalt: (m, { stone, roof, wall, accent }) => {
    const rows = [[0, 0, 2], [0.5, 0, 1.6], [-0.5, 0, 1.45], [0.25, 0.43, 1.2], [-0.25, 0.43, 0.95], [0.25, -0.43, 1.75], [-0.25, -0.43, 1.65], [0.75, 0.43, 0.7], [-0.75, 0.43, 0.5], [0.75, -0.43, 1.05], [0, 0.86, 0.45]]
    rows.forEach(([x, z, height], i) => {
      m.column([0.27, 0.27, height], 6, [stone, roof, stone, wall][i % 4], { at: [x, 0, z] })
    })
    return m.stone(0.13, accent, { at: [0, 0.55, 0.86] })
  },
  stiltHut: (m, { wall, roof, stone, accent }) => {
    for (const [x, z] of [[-0.75, -0.55], [0.75, -0.55], [-0.75, 0.55], [0.75, 0.55]]) {
      m.column([0.06, 0.07, 0.75], 5, stone, { at: [x, 0, z] })
    }
    return m
      .box([2, 0.12, 1.55], roof, { at: [0, 0.7, 0] })
      .box([1.35, 0.65, 0.95], wall, { at: [0, 0.82, -0.12] })
      .column([0.12, 1.3, 0.95], 6, roof, { at: [0, 1.42, -0.1], scale: [1, 1, 0.85] })
      .box([0.34, 0.5, 0.05], accent, { at: [-0.25, 0.82, 0.37] })
      .box([0.4, 0.06, 1], roof, { at: [0.6, 0.35, 1.05], turn: [0.75, 0, 0] })
  },
  temple: (m, { wall, stone, roof, accent }) => {
    const steps = [2.4, 1.85, 1.3]
    steps.forEach((width, i) => m.box([width, 0.42, width], i % 2 ? wall : stone, { at: [0, i * 0.42, 0] }))
    return m
      .box([0.75, 0.5, 0.7], wall, { at: [0, 1.26, 0] })
      .box([0.95, 0.14, 0.9], roof, { at: [0, 1.76, 0] })
      .box([0.55, 0.14, 0.5], stone, { at: [0, 1.9, 0] })
      .box([0.3, 0.36, 0.05], accent, { at: [0, 1.26, 0.35] })
      .box([0.5, 0.06, 1.75], roof, { at: [0, 0.58, 0.88], turn: [0.98, 0, 0] })
  },
  hammock: (m, { roof, stone, green, accent }) => {
    m.palm(1.9, roof, green, [-1, 0, 0], 0.1)
    m.palm(1.7, roof, green, [1, 0, 0], -0.1)
    const strips = 7
    for (let i = 0; i < strips; i++) {
      const t = (i / (strips - 1)) * 2 - 1
      m.box([0.3, 0.05, 0.5 - Math.abs(t) * 0.25], accent, { at: [t * 0.85, 0.4 + t * t * 0.42, 0.05], turn: [0, 0, t * 0.72] })
    }
    return m.stone(0.2, stone, { at: [0.45, 0.1, 0.8] })
  },
  stoneHead: (m, { stone, wall, green, accent }) =>
    m
      .box([1.35, 0.25, 1.15], wall)
      .box([1, 1.5, 0.85], stone, { at: [0, 0.25, 0], turn: [-0.06, 0, 0] })
      .box([1.1, 0.24, 0.98], stone, { at: [0, 1.25, 0.04] })
      .box([0.26, 0.62, 0.26], stone, { at: [0, 0.75, 0.46] })
      .box([0.6, 0.12, 0.12], wall, { at: [0, 0.52, 0.45] })
      .box([0.92, 0.28, 0.8], green, { at: [0, 1.7, -0.04] })
      .stone(0.14, accent, { at: [-0.5, 0.36, 0.62] }),
}

/** Builds the model of a stop, standing on level ground at height 0. */
export function createStopGeometry(kind: StopKind, { scene }: Biome) {
  const { stops, path, props, waterShallow } = scene
  return MODELS[kind](new Model(), {
    ...stops,
    accent: path,
    green: props.kind === 'canopy' ? props.color : '#7d9a5b',
    water: waterShallow,
  }).build()
}
