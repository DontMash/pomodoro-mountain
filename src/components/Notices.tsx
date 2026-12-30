import { FlagIcon, LoaderCircleIcon } from 'lucide-react'
import { useCelebration } from '@/hooks/use-celebration'
import { formatHours, formatMetres } from '@/lib/format'
import { cn } from '@/lib/utils'
import { totalMinutes } from '@/config/config'
import { useConfig } from '@/store/config'
import { useLandscape } from '@/store/landscape'
import { useView } from '@/store/view'
import { BIOMES } from '@/terrain/biomes'
import type { World } from '@/terrain/world'

/** Short messages above the scene: loading a terrain, reaching the summit. */
export function Notices({ world }: { world?: World }) {
  const pending = useLandscape((state) => state.pending)
  const panelOpen = useView((state) => state.panelOpen)
  const celebrating = useCelebration()

  return (
    <div
      role="status"
      className={cn(
        'pointer-events-none absolute inset-x-3 top-16 flex justify-center lg:top-5',
        panelOpen && 'sm:pr-96',
      )}
    >
      {pending ? (
        <p className="flex animate-in items-center gap-2.5 rounded-lg bg-card px-4 py-2.5 text-sm font-medium text-card-foreground duration-150 fade-in-0">
          <LoaderCircleIcon className="size-4 animate-spin text-primary" />
          Loading {BIOMES[pending].label} terrain
        </p>
      ) : (
        celebrating && world && <SummitBanner world={world} />
      )}
    </div>
  )
}

function SummitBanner({ world }: { world: World }) {
  const config = useConfig((state) => state.config)
  return (
    <div className="flex animate-in items-center gap-4 rounded-lg bg-primary py-3 pr-6 pl-4 text-primary-foreground duration-500 fade-in-0 slide-in-from-top-6 motion-reduce:slide-in-from-top-0">
      <FlagIcon className="size-8 shrink-0" />
      <div>
        <p className="font-display text-3xl leading-none font-medium">{world.peak} reached</p>
        <p className="mt-1 text-sm tabular-nums">
          {formatMetres(world.summitMetres)} in {config.rounds}{' '}
          {config.rounds === 1 ? 'round' : 'rounds'}, {formatHours(totalMinutes(config))}
        </p>
      </div>
    </div>
  )
}
