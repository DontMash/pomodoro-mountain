import { Maximize2Icon, Minimize2Icon } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useView } from '@/store/view'
import { HALF, WORLD_SIZE } from '@/terrain/heightfield'
import type { Landscape } from '@/terrain/landscape'
import { MINIMAP_SIZE } from '@/terrain/minimap'
import { ROUTE_SAMPLES, pointOnRoute } from '@/terrain/route'

interface Props {
  landscape: Landscape
  progress: number
}

/** The terrain at a glance. Clicking it shows the whole route in the scene. */
export function Minimap({ landscape: { world, surface }, progress }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const overview = useView((state) => state.overview)
  const toggleOverview = useView((state) => state.toggleOverview)

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    context?.putImageData(new ImageData(surface.minimap, MINIMAP_SIZE), 0, 0)
  }, [surface])

  const line = useMemo(() => {
    const { points } = world.route
    const pairs = []
    for (let s = 0; s < ROUTE_SAMPLES; s += 4) {
      pairs.push(`${points[s * 3].toFixed(1)},${points[s * 3 + 2].toFixed(1)}`)
    }
    pairs.push(`${world.highest.x},${world.highest.z}`)
    return pairs.join(' ')
  }, [world])
  const marker = pointOnRoute(world.route, progress, { x: 0, y: 0, z: 0 })
  const at = (position: number) => {
    const { x, z } = pointOnRoute(world.route, position, { x: 0, y: 0, z: 0 })
    return { cx: x, cy: z }
  }
  const { path, pathCasing, contour } = world.biome.scene

  const label = overview ? 'Return to the current position' : 'Show the whole route'
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={overview}
      title={label}
      onClick={toggleOverview}
      className="relative size-28 shrink-0 cursor-pointer overflow-hidden rounded-md outline-2 outline-offset-2 outline-transparent transition-[outline-color] hover:outline-border focus-visible:outline-ring aria-pressed:outline-foreground"
    >
      <canvas ref={canvas} width={MINIMAP_SIZE} height={MINIMAP_SIZE} className="size-full" />
      <svg
        viewBox={`${-HALF} ${-HALF} ${WORLD_SIZE} ${WORLD_SIZE}`}
        className="absolute inset-0 size-full"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <polyline points={line} stroke={contour} strokeWidth={1.2} strokeDasharray="0.1 3.2" />
        {progress > 0 && (
          <>
            <polyline
              points={line}
              pathLength={1}
              stroke={pathCasing}
              strokeWidth={5.4}
              strokeDasharray={`${progress} 1`}
              strokeLinecap="butt"
            />
            <polyline
              points={line}
              pathLength={1}
              stroke={path}
              strokeWidth={3}
              strokeDasharray={`${progress} 1`}
              strokeLinecap="butt"
            />
          </>
        )}
        {world.stops.map((stop) => (
          <circle
            key={stop.progress}
            {...at(stop.progress)}
            r={2.6}
            fill={pathCasing}
            stroke={progress >= stop.progress ? path : contour}
            strokeWidth={1.6}
          />
        ))}
        <circle
          cx={marker.x}
          cy={marker.z}
          r={4}
          fill={path}
          stroke={pathCasing}
          strokeWidth={1.8}
        />
      </svg>
      <span className="absolute right-1 bottom-1 rounded-sm bg-card p-1 text-card-foreground">
        {overview ? <Minimize2Icon className="size-3" /> : <Maximize2Icon className="size-3" />}
      </span>
    </button>
  )
}
