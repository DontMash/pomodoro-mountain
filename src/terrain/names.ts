import type { Landform } from './heightfield'
import { createRng } from './rng'

const STEMS = [
  'Adler', 'Birk', 'Eisen', 'Falken', 'Fern', 'Glas', 'Grim', 'Hafn', 'Hell',
  'Kalten', 'Krumm', 'Lang', 'Morgen', 'Nebel', 'Raben', 'Silber', 'Stein',
  'Storm', 'Varg', 'Wind', 'Winter', 'Wolken',
]
const PEAKS = ['horn', 'spitz', 'kogel', 'stock', 'tind', 'fell', 'berg', 'kamm']
const LAKES = ['see', 'vatn', 'mere', 'tarn']
const SEAS = [' Bay', ' Sound', ' Strait', ' Bight']

const ADJECTIVES = [
  'amber', 'bright', 'calm', 'clear', 'cold', 'distant', 'early', 'gentle',
  'golden', 'high', 'hidden', 'late', 'long', 'lucky', 'open', 'pale', 'quiet',
  'silver', 'slow', 'soft', 'steady', 'still', 'wide', 'wild',
]
const NOUNS = [
  'basin', 'boulder', 'cairn', 'cliff', 'creek', 'crest', 'dawn', 'fjord',
  'glacier', 'harbor', 'heron', 'ibex', 'larch', 'marmot', 'meadow', 'moraine',
  'pass', 'pine', 'raven', 'ridge', 'saddle', 'summit', 'trail', 'valley',
]

export function namePlaces(seed: string, landform: Landform) {
  const rng = createRng(seed, 'names')
  const peakStem = rng.pick(STEMS)
  const waterStem = rng.pick(STEMS.filter((stem) => stem !== peakStem))
  const hillStem = rng.pick(STEMS.filter((stem) => stem !== peakStem && stem !== waterStem))
  const peakEnd = rng.pick(PEAKS)
  return {
    peak: peakStem + peakEnd,
    water: waterStem + rng.pick(landform === 'lakes' ? LAKES : SEAS),
    hill: hillStem + rng.pick(PEAKS.filter((end) => end !== peakEnd)),
  }
}

/** A random seed that is easy to read aloud and retype. */
export function randomSeed(): string {
  const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)]
  const number = 100 + Math.floor(Math.random() * 900)
  return `${pick(ADJECTIVES)}-${pick(NOUNS)}-${number}`
}
