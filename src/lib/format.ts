/** 754000 -> "12:34". Rounds up, so a countdown reaches 0:00 only at the end. */
export function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`
}

const metres = new Intl.NumberFormat('en', { maximumFractionDigits: 0 })
export const formatMetres = (value: number) => `${metres.format(value)} m`

/** 115 -> "1h 55m". */
export function formatHours(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest}m`
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`
}
