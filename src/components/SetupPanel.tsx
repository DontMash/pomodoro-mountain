import { LinkIcon, ShuffleIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { LIMITS, MAX_SEED_LENGTH, normalizeSeed } from '@/config/config'
import { useIsPhone } from '@/hooks/use-is-phone'
import { notificationsSupported, playChime, requestNotifications } from '@/lib/alerts'
import { copyLink } from '@/lib/share'
import { useConfig } from '@/store/config'
import { useLandscape } from '@/store/landscape'
import { useLibrary } from '@/store/library'
import { useTimer } from '@/store/timer'
import { useView } from '@/store/view'
import { randomSeed } from '@/terrain/names'
import { BiomePicker } from './BiomePicker'
import { NumberStepper } from './NumberStepper'
import { SavedSetups } from './SavedSetups'

/** Settings beside the scene, which stays visible to preview every change. */
export function SetupPanel({ peak }: { peak: string }) {
  const open = useView((state) => state.panelOpen)
  const setOpen = useView((state) => state.setPanelOpen)
  const phone = useIsPhone()

  return (
    <Sheet open={open} onOpenChange={setOpen} modal={false}>
      <SheetContent
        side={phone ? 'bottom' : 'right'}
        showOverlay={false}
        // The timer and the scene stay usable while the panel is open.
        onInteractOutside={(event) => event.preventDefault()}
        className="gap-0 border-0! max-sm:h-[68dvh]! sm:w-96!"
      >
        <SheetHeader className="px-5 pt-4 pb-3">
          <SheetTitle className="text-lg font-semibold">Setup</SheetTitle>
          <SheetDescription className="sr-only">
            Choose the terrain and the length of each phase.
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto overscroll-contain px-5 pt-1 pb-6">
          <TerrainFields />
          <TimerFields />
          <AlertFields />
          <FieldSet>
            <FieldLegend>Saved setups</FieldLegend>
            <SavedSetups suggestedName={peak} />
          </FieldSet>
        </div>
        <SheetFooter className="border-t px-5 py-3">
          <Button
            size="lg"
            onClick={() => void copyLink(useConfig.getState().config)}
          >
            <LinkIcon />
            Copy link to this setup
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function TerrainFields() {
  const { seed, biome } = useConfig((state) => state.config)
  const loading = useLandscape((state) => state.pending)
  const update = useConfig((state) => state.update)
  // Applied on Enter or blur, since every change builds a new terrain.
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    const next = normalizeSeed(draft ?? '')
    if (next && next !== seed) update({ seed: next })
    setDraft(null)
  }

  return (
    <FieldSet>
      <FieldLegend>Terrain</FieldLegend>
      <BiomePicker value={biome} loading={loading} onChange={(next) => update({ biome: next })} />
      <Field>
        <FieldLabel htmlFor="seed">Seed</FieldLabel>
        <div className="flex gap-2">
          <Input
            id="seed"
            autoComplete="off"
            spellCheck={false}
            maxLength={MAX_SEED_LENGTH}
            value={draft ?? seed}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => event.key === 'Enter' && commit()}
          />
          <Button
            variant="secondary"
            onClick={() => {
              setDraft(null)
              update({ seed: randomSeed() })
            }}
          >
            <ShuffleIcon />
            Random
          </Button>
        </div>
        <FieldDescription>The same seed always gives the same terrain.</FieldDescription>
      </Field>
    </FieldSet>
  )
}

function TimerFields() {
  const config = useConfig((state) => state.config)
  const update = useConfig((state) => state.update)
  const underway = useTimer((state) => state.timer.status !== 'idle')

  return (
    <FieldSet>
      <FieldLegend>Timer</FieldLegend>
      <FieldGroup className="gap-3">
        <NumberStepper
          id="rounds"
          label="Rounds"
          value={config.rounds}
          {...LIMITS.rounds}
          onChange={(rounds) => update({ rounds })}
        />
        <NumberStepper
          id="focus"
          label="Focus"
          unit="min"
          step={5}
          value={config.focus}
          {...LIMITS.focus}
          onChange={(focus) => update({ focus })}
        />
        <NumberStepper
          id="short-break"
          label="Short break"
          unit="min"
          value={config.shortBreak}
          {...LIMITS.shortBreak}
          onChange={(shortBreak) => update({ shortBreak })}
        />
        <NumberStepper
          id="long-break"
          label="Long break"
          unit="min"
          step={5}
          value={config.longBreak}
          {...LIMITS.longBreak}
          onChange={(longBreak) => update({ longBreak })}
        />
        <Field orientation="horizontal">
          <FieldLabel htmlFor="auto-start">Start the next phase automatically</FieldLabel>
          <Switch
            id="auto-start"
            checked={config.autoStart}
            onCheckedChange={(autoStart) => update({ autoStart })}
          />
        </Field>
        {underway && (
          <FieldDescription>
            The current phase keeps its length. New times apply from the next one.
          </FieldDescription>
        )}
      </FieldGroup>
    </FieldSet>
  )
}

function AlertFields() {
  const { sound, notifications, setSound, setNotifications } = useLibrary()

  const toggleNotifications = async (wanted: boolean) => {
    if (wanted && !(await requestNotifications())) {
      toast('Notifications are blocked', {
        description: 'Allow them for this site in your browser settings.',
      })
      return
    }
    setNotifications(wanted)
  }

  return (
    <FieldSet>
      <FieldLegend>When a phase ends</FieldLegend>
      <FieldGroup className="gap-3">
        <Field orientation="horizontal">
          <FieldLabel htmlFor="sound">Play a chime</FieldLabel>
          <Switch
            id="sound"
            checked={sound}
            onCheckedChange={(next) => {
              setSound(next)
              if (next) playChime('focus')
            }}
          />
        </Field>
        {notificationsSupported && (
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="notifications">Send a notification</FieldLabel>
            </FieldContent>
            <Switch
              id="notifications"
              checked={notifications}
              onCheckedChange={(next) => void toggleNotifications(next)}
            />
          </Field>
        )}
      </FieldGroup>
    </FieldSet>
  )
}
