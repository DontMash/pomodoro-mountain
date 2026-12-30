import { LoaderCircleIcon } from 'lucide-react'
import { BIOMES, BIOME_IDS, type Biome, type BiomeId } from '@/terrain/biomes'

/** A tiny landscape in the biome's own colours. */
function BiomeSwatch({ scene }: Biome) {
  const { skyTop, bands, steep, waterDeep, path, pathCasing } = scene
  const trail = 'M22 47 C34 42 48 44 45 36 S62 30 60 14'
  return (
    <svg viewBox="0 0 96 56" preserveAspectRatio="xMidYMid slice" className="h-14 w-full">
      <rect width="96" height="56" fill={skyTop} />
      <path d="M-4 56 L18 28 L30 38 L60 10 L100 52 V56 Z" fill={bands[1]} />
      <path d="M60 10 L100 52 V56 H70 Z" fill={steep} opacity="0.55" />
      <path d="M45 24 L60 10 L74 24 L66 22 L60 27 L53 22 Z" fill={bands[4]} />
      <path d="M-4 46 C20 42 44 50 100 46 V60 H-4 Z" fill={waterDeep} />
      <path d={trail} fill="none" stroke={pathCasing} strokeWidth="5" />
      <path d={trail} fill="none" stroke={path} strokeWidth="2.6" />
    </svg>
  )
}

interface Props {
  value: BiomeId
  /** The biome whose terrain is still being generated. */
  loading: BiomeId | null
  onChange: (biome: BiomeId) => void
}

export function BiomePicker({ value, loading, onChange }: Props) {
  return (
    <div role="radiogroup" aria-label="Biome" className="grid grid-cols-3 gap-2">
      {BIOME_IDS.map((id) => (
        <label key={id} className="group cursor-pointer text-sm">
          <input
            type="radio"
            name="biome"
            value={id}
            checked={id === value}
            onChange={() => onChange(id)}
            className="peer sr-only"
          />
          <span className="relative block overflow-hidden rounded-md outline-2 outline-offset-2 outline-transparent group-hover:outline-border peer-checked:outline-primary peer-focus-visible:outline-ring">
            <BiomeSwatch {...BIOMES[id]} />
            {id === loading && (
              <span className="absolute inset-0 grid animate-in place-items-center bg-card/70 fade-in-0">
                <LoaderCircleIcon className="size-5 animate-spin text-card-foreground" />
              </span>
            )}
          </span>
          <span className="mt-1.5 block text-muted-foreground peer-checked:font-medium peer-checked:text-foreground">
            {BIOMES[id].label}
          </span>
        </label>
      ))}
    </div>
  )
}
