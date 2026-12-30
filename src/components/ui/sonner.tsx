import { Toaster as Sonner, type ToasterProps } from 'sonner'

/** Flat toasts in the colours of the active biome. */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      style={
        {
          '--normal-bg': 'var(--panel)',
          '--normal-text': 'var(--panel-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          fontFamily: 'inherit',
        } as React.CSSProperties
      }
      toastOptions={{
        style: { boxShadow: 'none' },
        actionButtonStyle: {
          background: 'var(--primary)',
          color: 'var(--primary-foreground)',
        },
      }}
      {...props}
    />
  )
}
