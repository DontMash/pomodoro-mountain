import { CELL, GRID, HALF, VISIBLE_RADIUS, gridToWorld } from './heightfield'
import { clamp } from './math'

/** Path searches run on every second grid vertex. */
const STRIDE = 2
export const NODES = (GRID - 1) / STRIDE + 1

export interface Spot {
  x: number
  z: number
}

/** Eight neighbours plus the knight moves, for smoother headings. */
const MOVES = [
  [1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2],
].flatMap(([x, z]) => [
  { x, z, run: Math.hypot(x, z) * CELL * STRIDE },
  { x: -x, z: -z, run: Math.hypot(x, z) * CELL * STRIDE },
])

export function toNode({ x, z }: Spot) {
  const ix = Math.round((x + HALF) / (CELL * STRIDE))
  const iz = Math.round((z + HALF) / (CELL * STRIDE))
  return clamp(iz, 0, NODES - 1) * NODES + clamp(ix, 0, NODES - 1)
}

export const toSpot = (node: number): Spot => ({
  x: gridToWorld((node % NODES) * STRIDE),
  z: gridToWorld(Math.floor(node / NODES) * STRIDE),
})

/** Picks the values at the search nodes from a field on the full grid. */
export function atNodes(field: Float32Array) {
  const values = new Float32Array(NODES * NODES)
  for (let iz = 0, i = 0; iz < NODES; iz++) {
    for (let ix = 0; ix < NODES; ix++, i++) values[i] = field[iz * STRIDE * GRID + ix * STRIDE]
  }
  return values
}

/** Binary min-heap of node ids ordered by an external priority. */
class NodeQueue {
  private ids: number[] = []
  private costs: number[] = []

  get size() {
    return this.ids.length
  }

  push(id: number, cost: number) {
    const { ids, costs } = this
    let i = ids.length
    ids.push(id)
    costs.push(cost)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (costs[parent] <= cost) break
      ids[i] = ids[parent]
      costs[i] = costs[parent]
      i = parent
    }
    ids[i] = id
    costs[i] = cost
  }

  pop(): number {
    const { ids, costs } = this
    const top = ids[0]
    const id = ids.pop()!
    const cost = costs.pop()!
    const size = ids.length
    if (size > 0) {
      let i = 0
      for (;;) {
        let child = i * 2 + 1
        if (child >= size) break
        if (child + 1 < size && costs[child + 1] < costs[child]) child++
        if (costs[child] >= cost) break
        ids[i] = ids[child]
        costs[i] = costs[child]
        i = child
      }
      ids[i] = id
      costs[i] = cost
    }
    return top
  }
}

/** Cost of a step between neighbouring nodes that are `run` apart, at least `run`. */
export type StepCost = (from: number, to: number, run: number) => number

export interface SearchTree {
  /** Total cost per node, infinite where the search did not get to. */
  cost: Float64Array
  /** The node before each node, -1 at the sources. */
  previous: Int32Array
}

/** Cheapest ways from any of the sources, to `goal` or to everywhere. */
export function explore(sources: Iterable<number>, step: StepCost, goal?: number): SearchTree {
  const cost = new Float64Array(NODES * NODES).fill(Infinity)
  const previous = new Int32Array(NODES * NODES).fill(-1)
  const done = new Uint8Array(NODES * NODES)
  const target = goal === undefined ? null : toSpot(goal)
  const ahead = (ix: number, iz: number) =>
    target
      ? Math.hypot(gridToWorld(ix * STRIDE) - target.x, gridToWorld(iz * STRIDE) - target.z)
      : 0

  const queue = new NodeQueue()
  for (const source of sources) {
    cost[source] = 0
    queue.push(source, 0)
  }
  while (queue.size > 0) {
    const id = queue.pop()
    if (id === goal) break
    if (done[id]) continue
    done[id] = 1
    const ix = id % NODES
    const iz = (id - ix) / NODES
    for (const move of MOVES) {
      const nx = ix + move.x
      const nz = iz + move.z
      if (nx < 0 || nz < 0 || nx >= NODES || nz >= NODES) continue
      const next = nz * NODES + nx
      if (done[next]) continue
      const wx = gridToWorld(nx * STRIDE)
      const wz = gridToWorld(nz * STRIDE)
      if (wx * wx + wz * wz > VISIBLE_RADIUS * VISIBLE_RADIUS) continue
      const total = cost[id] + step(id, next, move.run)
      if (total < cost[next]) {
        cost[next] = total
        previous[next] = id
        queue.push(next, total + ahead(nx, nz))
      }
    }
  }
  return { cost, previous }
}

/** The nodes from a source to `node`, in walking order. */
export function trace({ previous }: SearchTree, node: number) {
  const nodes: number[] = []
  for (let id = node; id !== -1; id = previous[id]) nodes.push(id)
  return nodes.reverse()
}
