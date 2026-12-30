import { useLayoutEffect } from 'react'
import { BIOMES, type BiomeId } from '@/terrain/biomes'

/** Dresses the interface in the colours of the terrain behind it. */
export function useBiomeTheme(id: BiomeId) {
  useLayoutEffect(() => {
    const { scene, scheme, ui } = BIOMES[id]
    const root = document.documentElement
    const tokens = {
      '--background': scene.skyBottom,
      '--panel': ui.panel,
      '--panel-foreground': ui.foreground,
      '--panel-muted': ui.mutedForeground,
      '--subtle': ui.subtle,
      '--border': ui.border,
      '--primary': scene.path,
      '--primary-foreground': ui.primaryForeground,
    }
    for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value)
    root.classList.toggle('dark', scheme === 'dark')
    root.style.colorScheme = scheme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', scene.skyTop)
  }, [id])
}
