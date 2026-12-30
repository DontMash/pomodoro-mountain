import { HeartIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Author, source code and donations, kept small so the timer stays in focus. */
export function Credits({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground',
        className,
      )}
    >
      <CreditLink href="https://www.soren.codes">
        Made with{' '}
        <HeartIcon role="img" aria-label="love" className="mx-0.5 inline size-3 fill-current" /> by
        soren.codes
      </CreditLink>
      <CreditLink href="https://github.com/DontMash/pomodoro-mountain">GitHub</CreditLink>
      <CreditLink href="https://kofi.soren.codes">Donate</CreditLink>
    </footer>
  )
}

/** Opens in a new tab, so that the running timer stays open. */
function CreditLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="rounded-sm underline-offset-4 transition-colors hover:text-card-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
    >
      {children}
    </a>
  )
}
