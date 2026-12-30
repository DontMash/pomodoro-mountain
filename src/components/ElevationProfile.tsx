import { useId, useMemo } from 'react'
import { STOP_LABELS } from '@/terrain/biomes'
import { pointOnRoute } from '@/terrain/route'
import type { World } from '@/terrain/world'

const STEPS = 160
const TOP = 8

interface Props {
  world: World
  progress: number
}

/** The journey's progress bar, shaped like the climb itself. */
export function ElevationProfile({ world, progress }: Props) {
  const clip = useId()

  const { area, ridge } = useMemo(() => {
    const out = { x: 0, y: 0, z: 0 }
    const points = Array.from({ length: STEPS + 1 }, (_, i) => {
      const { y } = pointOnRoute(world.route, i / STEPS, out)
      const height = 92 - (Math.max(0, y) / world.highest.y) * (92 - TOP)
      return `${((i / STEPS) * 100).toFixed(2)},${height.toFixed(2)}`
    })
    return {
      ridge: `M${points.join(' L')}`,
      area: `M0,100 L${points.join(' L')} L100,100 Z`,
    }
  }, [world])

  /** CSS position on the ridge line. */
  const onRidge = (at: number) => {
    const { y } = pointOnRoute(world.route, at, { x: 0, y: 0, z: 0 })
    const top = 92 - (Math.max(0, y) / world.highest.y) * (92 - TOP)
    return { left: `${at * 100}%`, top: `${top}%` }
  }

  return (
    <div>
      <div
        role="progressbar"
        aria-label={`Way from ${world.origin} to ${world.peak}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        className="relative h-14"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full">
          <clipPath id={clip}>
            <rect width={progress * 100} height="100" />
          </clipPath>
          <path d={area} className="fill-muted" />
          <g clipPath={`url(#${clip})`}>
            <path d={area} className="fill-primary opacity-25" />
          </g>
          <path
            d={ridge}
            vectorEffect="non-scaling-stroke"
            className="fill-none stroke-input"
            strokeWidth={1.5}
          />
          <g clipPath={`url(#${clip})`}>
            <path
              d={ridge}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-primary"
              strokeWidth={3}
            />
          </g>
        </svg>
        {world.stops.map((stop) => (
          <span
            key={stop.progress}
            title={STOP_LABELS[stop.kind]}
            data-reached={progress >= stop.progress || undefined}
            className="absolute size-2 -translate-1/2 rounded-full border-2 border-input bg-card data-reached:border-primary"
            style={onRidge(stop.progress)}
          />
        ))}
        <span
          className="absolute size-3.5 -translate-1/2 rounded-full border-2 border-card bg-primary"
          style={onRidge(progress)}
        />
      </div>
      <div className="mt-1 flex justify-between gap-4 text-xs text-muted-foreground">
        <span className="truncate">{world.origin}</span>
        <span className="truncate">{world.peak}</span>
      </div>
    </div>
  )
}
