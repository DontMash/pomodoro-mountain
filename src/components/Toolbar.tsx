import { LinkIcon, LoaderCircleIcon, ShuffleIcon, SlidersHorizontalIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { copyLink } from '@/lib/share'
import { useConfig } from '@/store/config'
import { useLandscape } from '@/store/landscape'
import { useView } from '@/store/view'
import { randomSeed } from '@/terrain/names'

export function Toolbar() {
  const update = useConfig((state) => state.update)
  const loading = useLandscape((state) => state.pending !== null)
  const setPanelOpen = useView((state) => state.setPanelOpen)

  const look = 'bg-card text-card-foreground hover:bg-secondary max-sm:size-9 max-sm:px-0'
  return (
    <nav
      aria-label="Terrain and setup"
      className="absolute top-3 right-3 flex gap-2 sm:top-5 sm:right-5"
    >
      <Button size="lg" className={look} onClick={() => update({ seed: randomSeed() })}>
        {loading ? <LoaderCircleIcon className="animate-spin" /> : <ShuffleIcon />}
        <span className="max-sm:sr-only">New terrain</span>
      </Button>
      <Button
        size="lg"
        className={look}
        onClick={() => void copyLink(useConfig.getState().config)}
      >
        <LinkIcon />
        <span className="max-sm:sr-only">Copy link</span>
      </Button>
      <Button size="lg" className={look} onClick={() => setPanelOpen(true)}>
        <SlidersHorizontalIcon />
        <span className="max-sm:sr-only">Setup</span>
      </Button>
    </nav>
  )
}
