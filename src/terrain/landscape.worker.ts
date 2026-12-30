import { createLandscape } from './landscape'
import type { LandscapeRequest } from './landscape'

// Generating a landscape takes a few hundred milliseconds. Doing it here keeps
// the page responsive.
addEventListener('message', ({ data }: MessageEvent<LandscapeRequest>) => {
  const landscape = createLandscape(data)
  const { world, surface } = landscape
  const buffers = [
    ...Object.values(world),
    ...Object.values(world.routeField),
    ...Object.values(world.rivers),
    ...Object.values(world.cameraRail),
    ...Object.values(surface),
    world.route.points,
  ].flatMap((value) => (ArrayBuffer.isView(value) ? [value.buffer as ArrayBuffer] : []))
  postMessage(landscape, { transfer: buffers })
})
