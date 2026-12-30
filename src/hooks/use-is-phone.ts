import { useSyncExternalStore } from 'react'

// Matches Tailwind's `max-sm`.
const query = matchMedia('(width < 40rem)')

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const useIsPhone = () => useSyncExternalStore(subscribe, () => query.matches)
