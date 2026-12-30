import { useEffect } from 'react'
import { useTimer } from '@/store/timer'

const DURATION_MS = 10_500

/** Ends the celebration, but only after it could be seen for its full length. */
export function useCelebration() {
  const celebrating = useTimer((state) => state.celebrating)
  const endCelebration = useTimer((state) => state.endCelebration)

  useEffect(() => {
    if (!celebrating) return
    let timeout = 0
    const watch = () => {
      clearTimeout(timeout)
      // In a background tab, wait for the person to come back.
      if (!document.hidden) timeout = window.setTimeout(endCelebration, DURATION_MS)
    }
    watch()
    document.addEventListener('visibilitychange', watch)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', watch)
    }
  }, [celebrating, endCelebration])

  return celebrating
}
