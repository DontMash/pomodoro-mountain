import { LinkIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { encodeConfig, totalMinutes } from '@/config/config'
import { formatHours } from '@/lib/format'
import { copyLink } from '@/lib/share'
import { useConfig } from '@/store/config'
import { useLibrary, type SavedSetup } from '@/store/library'
import { BIOMES } from '@/terrain/biomes'

export function SavedSetups({ suggestedName }: { suggestedName: string }) {
  const [name, setName] = useState('')
  const setups = useLibrary((state) => state.setups)
  const save = useLibrary((state) => state.save)

  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const chosen = name.trim() || suggestedName
          save(chosen, useConfig.getState().config)
          setName('')
          toast(`Saved ${chosen}`)
        }}
      >
        <Input
          aria-label="Name for this setup"
          placeholder={suggestedName}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Save setup
        </Button>
      </form>
      {setups.length > 0 && (
        <ul className="-mx-2 flex flex-col">
          {setups.map((setup) => (
            <SetupRow key={setup.id} setup={setup} />
          ))}
        </ul>
      )}
    </>
  )
}

function SetupRow({ setup }: { setup: SavedSetup }) {
  const { name, config } = setup
  const active = useConfig((state) => encodeConfig(state.config) === encodeConfig(config))
  const update = useConfig((state) => state.update)

  const remove = () => {
    const { setups, remove, restore } = useLibrary.getState()
    const index = setups.indexOf(setup)
    remove(setup.id)
    toast(`Deleted ${name}`, {
      action: { label: 'Undo', onClick: () => restore(setup, index) },
    })
  }

  return (
    <li className="flex items-center gap-1 rounded-md pr-1 hover:bg-muted">
      <button
        type="button"
        aria-current={active || undefined}
        onClick={() => update(config)}
        className="min-w-0 flex-1 cursor-pointer rounded-md px-2 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{name}</span>
          {active && <span className="text-xs text-muted-foreground">Active</span>}
        </span>
        <span className="block truncate text-xs text-muted-foreground tabular-nums">
          {BIOMES[config.biome].label}, {config.rounds} × {config.focus} min,{' '}
          {formatHours(totalMinutes(config))} in total
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy link to ${name}`}
        onClick={() => void copyLink(config)}
      >
        <LinkIcon />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${name}`} onClick={remove}>
        <Trash2Icon />
      </Button>
    </li>
  )
}
