import { BIOMES, LAYOUT_BIOME, type Biome, type BiomeId } from './biomes'
import {
  clearPitches,
  createCameraRail,
  createOverviewAzimuth,
  type CameraRail,
} from './camera-rail'
import { shoreDistance } from './grid-filters'
import {
  createHeightfield,
  findExtremes,
  reshape,
  sampleHeight,
  type GridPoint,
  type Landform,
} from './heightfield'
import { planJourneys, type Waypoint } from './itinerary'
import { lerp } from './math'
import { namePlaces } from './names'
import { createRng } from './rng'
import {
  clearance,
  createRoute,
  createRouteField,
  createTrack,
  cutBench,
  fords,
  liftRoute,
  roundLengths,
  type Route,
  type RouteField,
  type Track,
} from './route'
import { carveRivers, layRivers, type Course, type Rivers } from './rivers'
import { chooseStart, findHills, type Hill, type Start } from './start'
import { findSites, fitSites, levelSites, placeStops, type Site, type Stop } from './stops'
import { endOnSummit } from './summit'

export interface World {
  seed: string
  biome: Biome
  /** Number of focus rounds the route was planned for. */
  rounds: number
  landform: Landform
  heights: Float32Array
  /** Distance to the nearest shore: positive on water, negative on land. */
  shore: Float32Array
  lowest: GridPoint
  highest: GridPoint
  rivers: Rivers
  route: Route
  routeField: RouteField
  /** One for each break on the way, in order. */
  stops: Stop[]
  cameraRail: CameraRail
  overviewAzimuth: number
  peak: string
  /** Name of the hill or the water where the route begins. */
  origin: string
  start: Start
  summitMetres: number
}

/** Room the way needs beside its own earlier stretches. */
const CLEARANCE = 1.8
/** How far off the rounds may be, as a share of their length, to gain a bridge. */
const BRIDGE_WORTH = 0.25

/** The landscape as nature left it, in the form of one biome. */
interface Ground {
  heights: Float32Array
  shore: Float32Array
  rivers: Rivers
}

/** What the seed alone decides, so that all biomes share it. */
interface Wilderness {
  landform: Landform
  /** The ground everything is laid out on, before the rivers. */
  relief: Float32Array
  courses: Course[]
  /** The same ground with the rivers. */
  ground: Ground
  highest: GridPoint
  hills: Hill[]
  start: Start
}

/** The way to the summit from above. It depends on the seed and the timer. */
interface Journey {
  waypoints: Waypoint[]
  track: Track
  sites: Site[]
  /** Directions of the camera along the route. */
  azimuths: Float32Array
  overviewAzimuth: number
}

/** Keeps the latest result, for when a change does not affect this part. */
function remember<Args extends unknown[], Result>(create: (...args: Args) => Result) {
  let latest: { args: Args; result: Result } | null = null
  return (...args: Args) => {
    if (!latest || latest.args.some((arg, i) => arg !== args[i])) {
      latest = { args, result: create(...args) }
    }
    return latest.result
  }
}

function createGround(relief: Float32Array, courses: Course[]): Ground {
  const heights = relief.slice()
  const rivers = carveRivers(heights, courses)
  return { heights, shore: shoreDistance(heights), rivers }
}

const wildernessOf = remember((seed: string): Wilderness => {
  const field = createHeightfield(seed, BIOMES[LAYOUT_BIOME].shape)
  const { heights: relief, layout, lowest, highest } = field
  const hills = findHills(relief, highest)
  const start = chooseStart(seed, relief, hills, lowest, highest)
  const courses = layRivers(seed, relief, start, highest)
  const ground = createGround(relief, courses)
  return {
    landform: layout.landform,
    relief,
    courses,
    ground,
    highest: findExtremes(ground.heights).highest,
    hills,
    start,
  }
})

const groundOf = remember((seed: string, biome: BiomeId): Ground => {
  const { relief, courses, ground } = wildernessOf(seed)
  if (biome === LAYOUT_BIOME) return ground
  const formed = createHeightfield(seed, BIOMES[biome].shape)
  return createGround(reshape(relief, formed.heights), courses)
})

/**
 * Draws the plans and picks the one whose rounds come closest to the wanted
 * distance. Looks at further groups of plans for as long as every way runs into
 * itself or into a river.
 */
function pickJourney(
  heights: Float32Array,
  rivers: Rivers,
  groups: Iterable<Waypoint[][]>,
  distance: number,
) {
  let best: { waypoints: Waypoint[]; track: Track; room: number; flaws: number } | null = null
  for (const plans of groups) {
    for (const waypoints of plans) {
      const track = createTrack(heights, rivers, waypoints)
      const room = fords(track, rivers) ? 0 : clearance(track)
      const lengths = roundLengths(track, waypoints)
      const squares = lengths.reduce((sum, length) => sum + (length / distance - 1) ** 2, 0)
      const flaws =
        Math.sqrt(squares / lengths.length) +
        (track.bridges.length === 0 ? BRIDGE_WORTH : 0) +
        Math.max(0, CLEARANCE - room) * 10
      if (!best || flaws < best.flaws) best = { waypoints, track, room, flaws }
    }
    if (best && best.room >= CLEARANCE) break
  }
  return best!
}

const journeyOf = remember((seed: string, rounds: number, distance: number): Journey => {
  const { ground, highest, hills, start } = wildernessOf(seed)
  const { heights, shore, rivers } = ground
  const plans = planJourneys(
    seed,
    heights,
    shore,
    rivers,
    hills,
    start,
    highest,
    rounds,
    distance,
  )
  const { waypoints, track } = pickJourney(heights, rivers, plans, distance)

  // A first draft of the route tells where the camera will be at each stop.
  const draft = createRoute(heights, rivers, track, waypoints, new Map())
  const sites = findSites(
    {
      heights,
      shore,
      rivers,
      routeField: createRouteField(draft),
      cameraRail: createCameraRail(heights, draft, highest),
    },
    track,
    waypoints,
  )
  const built = buildRoute(ground, waypoints, track, sites)
  return {
    waypoints,
    track,
    sites,
    azimuths: createCameraRail(built.heights, built.route, highest).azimuths,
    overviewAzimuth: createOverviewAzimuth(built.heights, built.route, highest),
  }
})

/** Lays the route and its stops over the ground, which adapts to them. */
function buildRoute(ground: Ground, waypoints: Waypoint[], way: Track, places: Site[]) {
  const { rivers } = ground
  const heights = ground.heights.slice()
  const track = endOnSummit(heights, way)
  const sites = fitSites(heights, places)
  const levels = new Map(sites.map(({ waypoint, level }) => [waypoint, level]))
  const route = createRoute(heights, rivers, track, waypoints, levels)
  const routeField = createRouteField(route)
  cutBench(heights, rivers, route, routeField)
  levelSites(heights, rivers, routeField, sites)
  liftRoute(heights, route)
  return { heights, route, routeField, sites }
}

/**
 * Generates a complete landscape, with a route that covers about `distance` in
 * every round. The same arguments give the same world.
 */
export function createWorld(
  seed: string,
  biomeId: BiomeId,
  rounds: number,
  distance: number,
): World {
  const biome = BIOMES[biomeId]
  const { landform, start } = wildernessOf(seed)
  const planned = journeyOf(seed, rounds, distance)
  const { waypoints, track, azimuths, overviewAzimuth } = planned
  const ground = groundOf(seed, biomeId)
  const built = buildRoute(ground, waypoints, track, planned.sites)
  const { heights, route, routeField, sites } = built

  const [minMetres, maxMetres] = biome.shape.summitMetres
  const names = namePlaces(seed, landform)
  const metres = lerp(minMetres, maxMetres, createRng(seed, 'elevation').next())
  const onHill = start.kind === 'hill'
  return {
    seed,
    biome,
    rounds,
    landform,
    heights,
    // The arrays may be handed to another thread, so each world gets its own.
    shore: ground.shore.slice(),
    rivers: structuredClone(ground.rivers),
    ...findExtremes(heights),
    route,
    routeField,
    stops: placeStops(seed, biome.scene.stops.kinds, sites, route.rounds),
    cameraRail: {
      azimuths: azimuths.slice(),
      pitches: clearPitches(heights, route, azimuths),
    },
    overviewAzimuth,
    peak: names.peak,
    origin: onHill ? names.hill : names.water,
    start: onHill ? { ...start, y: sampleHeight(ground.heights, start.x, start.z) } : start,
    summitMetres: Math.round(metres),
  }
}

/** Elevation above the water in metres, for a height in world units. */
export const toMetres = (world: World, y: number) =>
  Math.max(0, Math.round((y / world.highest.y) * world.summitMetres))
