import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  DEFAULT_CONFIG,
  decodeConfig,
  encodeConfig,
  sanitizeConfig,
  type Config,
} from '@/config/config'

interface ConfigStore {
  config: Config
  update: (patch: Partial<Config>) => void
}

const initialConfig = decodeConfig(location.search) ?? DEFAULT_CONFIG

/** The active setup. A shared link wins over what this browser used last. */
export const useConfig = create<ConfigStore>()(
  persist(
    (set) => ({
      config: initialConfig,
      update: (patch) =>
        set(({ config }) => ({ config: sanitizeConfig({ ...config, ...patch }) })),
    }),
    {
      name: 'pomodoro-mountain/config',
      partialize: ({ config }) => ({ config }),
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<ConfigStore>
        const config = decodeConfig(location.search) ?? sanitizeConfig(stored.config ?? {})
        return { ...current, config }
      },
    },
  ),
)

/** Mirrors the active setup in the address bar, so it is always shareable. */
function syncAddressBar({ config }: ConfigStore) {
  const search = `?${encodeConfig(config)}`
  if (search !== location.search) {
    history.replaceState(history.state, '', `${location.pathname}${search}`)
  }
}

syncAddressBar(useConfig.getState())
useConfig.subscribe(syncAddressBar)
