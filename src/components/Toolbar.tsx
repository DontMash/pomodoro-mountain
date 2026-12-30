import {
  LinkIcon,
  LoaderCircleIcon,
  MousePointer2Icon,
  MousePointer2OffIcon,
  ShuffleIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { copyLink } from '@/lib/share'
import { useConfig } from '@/store/config'
import { useLandscape } from '@/store/landscape'
import { useLibrary } from '@/store/library'
import { useView } from '@/store/view'
import { randomSeed } from '@/terrain/names'

const look = 'bg-card text-card-foreground hover:bg-secondary max-sm:size-9 max-sm:px-0'

export function Toolbar() {
  const update = useConfig((state) => state.update)
  const loading = useLandscape((state) => state.pending !== null)
  const setPanelOpen = useView((state) => state.setPanelOpen)

  return (
    <nav
      aria-label="Terrain and setup"
      className="absolute top-3 right-3 flex gap-2 sm:top-5 sm:right-5"
    >
      <FollowPointerButton />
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

/**
 * Applies to this browser only, so links do not carry it. Hidden with reduced
 * motion, where the camera never follows.
 */
function FollowPointerButton() {
  const follow = useLibrary((state) => state.followPointer)
  const toggle = useLibrary((state) => state.toggleFollowPointer)

  const label = follow ? 'Stop following the pointer' : 'Follow the pointer'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon-lg"
          className={`${look} motion-reduce:hidden`}
          aria-label={label}
          onClick={toggle}
        >
          {follow ? <MousePointer2Icon /> : <MousePointer2OffIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
