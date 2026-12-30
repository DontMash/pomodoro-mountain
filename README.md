<img src=".github/icon.svg" alt="" width="96" height="96">

# Pomodoro Mountain

A Pomodoro timer set in a generated 3D landscape. A trail is drawn from the
shore or another hill to the single highest summit, spread over all focus
rounds. It leads up and down on the way and crosses rivers on bridges. Every
short break is spent at a landmark beside the trail, and the long break at the
summit.

![The timer beside a snow-capped island mountain. A red trail crosses a bridge, passes three landmarks and leads on to the flag on the summit.](.github/preview.png)

```sh
pnpm install
pnpm dev      # development server
pnpm test     # terrain guarantees, timer and link tests
pnpm build    # static site in dist/, works from any path
```

## How it fits together

| Folder           | Contents                                                              |
| ---------------- | --------------------------------------------------------------------- |
| `src/terrain`    | Seeded generator in plain TypeScript: heights, rivers, route, light   |
| `src/scene`      | three.js scene (react-three-fiber): shaders, models, camera rig       |
| `src/config`     | The shareable setup and its link format                               |
| `src/store`      | zustand stores: setup, timer, landscape, saved setups, view           |
| `src/components` | Interface, built on shadcn/ui (`components/ui`)                       |

- **Terrain.** The seed decides the layout (lakes, coast, island or
  archipelago), and the biome changes its form and colours. Every world has one
  clear summit and a body of water. `world-checks.ts` tests this per biome.
- **Biomes.** Changing the biome leads to the same place in another form.
  `world.ts` lays out the shore, rivers, route, stops and camera on the ground of
  one biome (`LAYOUT_BIOME`) and fits them to the ground of all others. Where a
  crater replaces the peak, `summit.ts` ends the route on its rim.
- **Links.** The address bar always holds the complete setup, for example
  `?seed=quiet-ridge-482&biome=alpine&focus=25&short=5&long=15&rounds=4&auto=0`.
  Changing the generator changes what existing links show.
- **Loading.** A worker generates each landscape, so the page stays responsive.
  The old terrain sinks into mist and the new one rises once it is ready.
- **Start.** `start.ts` begins on another hill if one can be reached over land
  and the seed says so, otherwise at the shore of the lowest water.
- **Rivers.** `rivers.ts` carves one or two into the finished heights. Like the
  start, their courses depend only on the seed.
- **Journey.** `itinerary.ts` chooses the places to visit, preferring level
  ground, other hills, some way down, and a leg across a river. `route.ts` finds
  the way between them, with straight bridges that keep away from the source.
  The number of rounds and the focus time are part of the plan, so changing them
  draws a new route on the same terrain. The marker is on it at once, and the
  camera catches up.
- **Distance.** `pace.ts` turns the focus time into the distance between stops,
  about two world units per minute. It aims for 60 to 300 units in total, since
  few landscapes have room for more. Where a length does not fit, the planner
  tries shorter routes, then longer ones.
- **Stops.** `stops.ts` places one landmark at the end of every round but the
  last and levels the ground between it and the trail. Neighbouring stops
  always differ in kind.
- **Timer.** Time comes from timestamps and a worker provides the ticks, so
  background tabs stay on time. A session survives a reload of its tab. The back
  button restarts the phase, then goes back one phase per click. Resetting the
  trip can be undone. Loading a saved setup during a phase resets the trip too,
  after a confirmation.
- **New biome.** Add an entry to `src/terrain/biomes.ts`, including its four
  landmarks. New kinds of landmark also need a model in
  `src/scene/stop-models.ts`.

Space starts and pauses the timer. Scrolling zooms. Clicking the map shows the
whole route. The view shifts with the pointer. The first button at the top right
turns that off, for this browser only and not in shared links.
