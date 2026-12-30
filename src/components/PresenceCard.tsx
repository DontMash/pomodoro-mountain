import { PauseIcon, PlayIcon, RotateCcwIcon, SkipBackIcon, SkipForwardIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { Presence } from '@/hooks/use-presence'
import { useTimer } from '@/store/timer'
import type { Landscape } from '@/terrain/landscape'
import { ElevationProfile } from './ElevationProfile'
import { Minimap } from './Minimap'

const NEXT_START = {
  focus: 'Start focus',
  shortBreak: 'Start short break',
  longBreak: 'Start long break',
}

interface Props {
  landscape: Landscape
  presence: Presence
  ref: React.Ref<HTMLElement>
}

export function PresenceCard({ landscape, presence, ref }: Props) {
  const phase = useTimer((state) => state.timer.phase)
  const status = useTimer((state) => state.timer.status)
  const toggle = useTimer((state) => state.toggle)
  const atStart = useTimer(
    ({ timer }) => timer.status === 'idle' && timer.phase === 'focus' && timer.round === 1,
  )
  const back = useTimer((state) => state.back)
  const startOver = useTimer((state) => state.startOver)
  const skip = useTimer((state) => state.skip)

  const running = status === 'running'
  const { activity, position, remaining, session, clock, progress } = presence

  return (
    <section
      ref={ref}
      aria-label="Timer"
      className="absolute inset-x-3 bottom-3 rounded-lg bg-card p-4 text-card-foreground transition-colors duration-300 sm:right-auto sm:bottom-5 sm:left-5 sm:w-96"
    >
      <div className="flex gap-4">
        <Minimap landscape={landscape} progress={progress} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            role="timer"
            aria-label="Time remaining"
            className="font-display text-[4.25rem] leading-[0.8] font-medium tracking-tight tabular-nums"
          >
            {clock}
          </div>
          <div aria-live="polite" className="mt-auto min-w-0">
            <h2 className="truncate text-base leading-snug font-semibold">{activity}</h2>
            <p className="truncate text-sm text-muted-foreground">{session}</p>
          </div>
        </div>
      </div>

      <p className="mt-3 flex justify-between gap-3 text-sm tabular-nums">
        <span className="truncate">{position}</span>
        <span className="shrink-0 text-muted-foreground">{remaining}</span>
      </p>
      <ElevationProfile world={landscape.world} progress={progress} />

      <div className="mt-3 flex gap-2">
        <Button size="lg" className="flex-1" onClick={toggle}>
          {running ? <PauseIcon /> : <PlayIcon />}
          {running ? 'Pause' : status === 'paused' ? 'Continue' : NEXT_START[phase]}
        </Button>
        <IconAction
          label={status === 'idle' ? 'Back to the previous phase' : 'Restart this phase'}
          disabled={atStart}
          onClick={back}
        >
          <SkipBackIcon />
        </IconAction>
        <IconAction label="Skip to the next phase" onClick={skip}>
          <SkipForwardIcon />
        </IconAction>
        <IconAction
          label="Reset and start over"
          disabled={atStart}
          onClick={() => {
            const undo = startOver()
            const { origin, start } = landscape.world
            toast(start.kind === 'hill' ? `Back on ${origin}` : `Back at the shore of ${origin}`, {
              action: { label: 'Undo', onClick: undo },
            })
          }}
        >
          <RotateCcwIcon />
        </IconAction>
      </div>
    </section>
  )
}

interface IconActionProps {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}

function IconAction({ label, disabled, onClick, children }: IconActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
