import { MinusIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { clamp } from '@/terrain/math'

interface Props {
  id: string
  label: string
  unit?: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}

export function NumberStepper({
  id,
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  onChange,
}: Props) {
  // While typing, the text may be empty or out of range. It is applied on blur.
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    const typed = Number.parseInt(draft ?? '', 10)
    if (Number.isFinite(typed)) onChange(clamp(typed, min, max))
    setDraft(null)
  }
  /** Moves to the next multiple of `step`, e.g. 25 to 30 or 27 to 30. */
  const nudge = (direction: 1 | -1) => {
    const steps = direction > 0 ? Math.floor(value / step) + 1 : Math.ceil(value / step) - 1
    setDraft(null)
    onChange(clamp(steps * step, min, max))
  }

  return (
    <Field orientation="horizontal">
      <FieldLabel htmlFor={id}>
        {label}
        {unit && <span className="font-normal text-muted-foreground">{unit}</span>}
      </FieldLabel>
      <div className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="icon"
          aria-label={`Less: ${label}`}
          disabled={value <= min}
          onClick={() => nudge(-1)}
        >
          <MinusIcon />
        </Button>
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          className="w-14 text-center tabular-nums"
          value={draft ?? value}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault()
              nudge(event.key === 'ArrowUp' ? 1 : -1)
            }
          }}
        />
        <Button
          variant="secondary"
          size="icon"
          aria-label={`More: ${label}`}
          disabled={value >= max}
          onClick={() => nudge(1)}
        >
          <PlusIcon />
        </Button>
      </div>
    </Field>
  )
}
