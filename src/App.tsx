import { Suspense, lazy, useEffect, useRef } from 'react'
import { Credits } from '@/components/Credits'
import { Notices } from '@/components/Notices'
import { PresenceCard } from '@/components/PresenceCard'
import { SceneBoundary } from '@/components/SceneBoundary'
import { SetupPanel } from '@/components/SetupPanel'
import { Toolbar } from '@/components/Toolbar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useBiomeTheme } from '@/hooks/use-biome-theme'
import { useIsPhone } from '@/hooks/use-is-phone'
import { usePresence, useTabPresence } from '@/hooks/use-presence'
import { useTimerEngine } from '@/hooks/use-timer-engine'
import { useConfig } from '@/store/config'
import { useLandscape } from '@/store/landscape'
import { useView } from '@/store/view'
import type { Landscape } from '@/terrain/landscape'

const Scene = lazy(() => import('@/scene/Scene'))

export default function App() {
  const landscape = useLandscape((state) => state.landscape)
  const biome = useConfig((state) => state.config.biome)
  // The interface changes its colours together with the terrain.
  useBiomeTheme(landscape?.world.biome.id ?? biome)

  return (
    <TooltipProvider>
      <h1 className="sr-only">Pomodoro Mountain</h1>
      {landscape && <Journey landscape={landscape} />}
      <Notices world={landscape?.world} />
      <Toaster position="top-center" />
    </TooltipProvider>
  )
}

function Journey({ landscape }: { landscape: Landscape }) {
  const { world } = landscape
  useTimerEngine(world)

  return (
    <>
      <div className="absolute inset-0" aria-hidden>
        <SceneBoundary>
          <Suspense>
            <Scene landscape={landscape} />
          </Suspense>
        </SceneBoundary>
      </div>
      <Toolbar />
      <Session landscape={landscape} />
      <SetupPanel peak={world.peak} />
      <CornerCredits />
    </>
  )
}

/** The credits in the corner the timer leaves free. The open panel covers it. */
function CornerCredits() {
  const phone = useIsPhone()
  const panelOpen = useView((state) => state.panelOpen)
  if (phone || panelOpen) return null
  return (
    <Credits className="absolute right-5 bottom-5 rounded-md bg-card/70 px-2 py-1 max-md:max-w-44 max-md:justify-end" />
  )
}

/** Holds everything that changes with every tick of the clock. */
function Session({ landscape }: { landscape: Landscape }) {
  const card = useRef<HTMLElement>(null)
  const presence = usePresence(landscape.world)
  useTabPresence(landscape.world, presence)
  useCoveredArea(card)
  return <PresenceCard ref={card} landscape={landscape} presence={presence} />
}

/** Tells the scene how much of it the interface hides. */
function useCoveredArea(card: React.RefObject<HTMLElement | null>) {
  const phone = useIsPhone()
  const panelOpen = useView((state) => state.panelOpen)
  const overview = useView((state) => state.overview)
  const setCovered = useView((state) => state.setCovered)

  useEffect(() => {
    const measure = () => {
      const { offsetLeft = 0, offsetWidth = 0, offsetHeight = 0 } = card.current ?? {}
      if (phone) {
        const bottom = panelOpen ? innerHeight * 0.68 : offsetHeight + 12
        setCovered({ left: 0, right: 0, bottom })
      } else {
        // The overview needs the space beside the card, and so does a low
        // window, where the card reaches up to the middle of the scene.
        const room = innerWidth - offsetWidth - (panelOpen ? 384 : 0)
        const beside = (overview && room > 360) || (innerHeight < 560 && !panelOpen)
        setCovered({
          left: beside ? offsetLeft + offsetWidth : 0,
          right: panelOpen ? 384 : 0,
          bottom: 0,
        })
      }
    }
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [card, phone, panelOpen, overview, setCovered])
}
