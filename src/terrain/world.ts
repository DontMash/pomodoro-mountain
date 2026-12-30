import { BIOMES, type Biome, type BiomeId } from './biomes'
import { createCameraRail, createOverviewAzimuth, type CameraRail } from './camera-rail'
import { shoreDistance } from './grid-filters'
import { createHeightfield, findExtremes, type GridPoint, type Landform } from './heightfield'
import { planJourney, type Waypoint } from './itinerary'
import { lerp } from './math'
import { namePlaces } from './names'
import { createRng } from './rng'
import {
  clearance,
  createRoute,
  createRouteField,
  createTrack,
  cutBench,
  liftRoute,
  type Route,
  type RouteField,
  type Track,
} from './route'
import { carveRivers, type Rivers } from './rivers'
import { chooseStart, findHills, type Hill, type Start } from './start'
import { findSites, levelSites, placeStops, type Stop } from './stops'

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

/** The landscape as nature left it. It does not depend on the rounds. */
interface Wilderness {
  seed: string
  biome: Biome
  landform: Landform
  heights: Float32Array
  shore: Float32Array
  rivers: Rivers
  highest: GridPoint
  hills: Hill[]
  start: Start
}

function createWilderness(seed: string, biome: Biome): Wilderness {
  const { heights, layout, lowest, highest } = createHeightfield(seed, biome)
  const hills = findHills(heights, highest)
  const start = chooseStart(seed, heights, hills, lowest, highest)
  const rivers = carveRivers(seed, heights, start, highest)
  return {
    seed,
    biome,
    landform: layout.landform,
    heights,
    shore: shoreDistance(heights),
    rivers,
    highest: findExtremes(heights).highest,
    hills,
    start,
  }
}

/** Draws the best plan whose way does not run into itself. */
function pickJourney(heights: Float32Array, rivers: Rivers, plans: Waypoint[][]) {
  let best: { waypoints: Waypoint[]; track: Track; room: number } | null = null
  for (const waypoints of plans) {
    const track = createTrack(heights, rivers, waypoints)
    const room = clearance(track)
    if (!best || room > best.room) best = { waypoints, track, room }
    if (room > CLEARANCE) break
  }
  return best!
}

/** Changing only the rounds is common, and need not start from scratch. */
let latest: Wilderness | null = null

/** Generates a complete landscape. The same arguments give the same world. */
export function createWorld(seed: string, biomeId: BiomeId, rounds: number): World {
  const biome = BIOMES[biomeId]
  if (latest?.seed !== seed || latest.biome !== biome) latest = createWilderness(seed, biome)
  const { landform, highest, hills, start, shore } = latest
  const heights = latest.heights.slice()
  // The arrays may be handed to another thread, so each world gets its own.
  const rivers = structuredClone(latest.rivers)

  const plans = planJourney(seed, heights, shore, rivers, hills, start, highest, rounds)
  const { waypoints, track } = pickJourney(heights, rivers, plans)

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
  const levels = new Map(sites.map(({ waypoint, level }) => [waypoint, level]))
  const route = createRoute(heights, rivers, track, waypoints, levels)
  const routeField = createRouteField(route)
  cutBench(heights, rivers, route, routeField)
  levelSites(heights, rivers, routeField, sites)
  liftRoute(heights, route)

  const [minMetres, maxMetres] = biome.shape.summitMetres
  const names = namePlaces(seed, landform)
  const metres = lerp(minMetres, maxMetres, createRng(seed, 'elevation').next())
  return {
    seed,
    biome,
    rounds,
    landform,
    heights,
    shore: shore.slice(),
    ...findExtremes(heights),
    rivers,
    route,
    routeField,
    stops: placeStops(seed, biome.scene.stops.kinds, sites, route.rounds),
    cameraRail: createCameraRail(heights, route, highest),
    overviewAzimuth: createOverviewAzimuth(heights, route, highest),
    peak: names.peak,
    origin: start.kind === 'hill' ? names.hill : names.water,
    start,
    summitMetres: Math.round(metres),
  }
}

/** Elevation above the water in metres, for a height in world units. */
export const toMetres = (world: World, y: number) =>
  Math.max(0, Math.round((y / world.highest.y) * world.summitMetres))
