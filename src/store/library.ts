import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { sanitizeConfig, type Config } from '@/config/config'

export interface SavedSetup {
  id: string
  name: string
  config: Config
}

interface LibraryStore {
  setups: SavedSetup[]
  sound: boolean
  notifications: boolean
  /** Lets the pointer shift the camera a little. */
  followPointer: boolean
  /** Saves under a name, replacing a setup that already has it. */
  save: (name: string, config: Config) => void
  remove: (id: string) => void
  restore: (setup: SavedSetup, index: number) => void
  setSound: (sound: boolean) => void
  setNotifications: (notifications: boolean) => void
  toggleFollowPointer: () => void
}

const STORAGE_KEY = 'pomodoro-mountain/library'

/** Saved setups and personal preferences. These stay in this browser. */
export const useLibrary = create<LibraryStore>()(
  persist(
    (set) => ({
      setups: [],
      sound: true,
      notifications: false,
      followPointer: true,
      save: (name, config) =>
        set(({ setups }) => {
          const existing = setups.find((s) => s.name === name)
          return existing
            ? { setups: setups.map((s) => (s === existing ? { ...s, config } : s)) }
            : { setups: [{ id: `${Date.now()}-${Math.random()}`, name, config }, ...setups] }
        }),
      remove: (id) => set(({ setups }) => ({ setups: setups.filter((s) => s.id !== id) })),
      restore: (setup, index) =>
        set(({ setups }) => ({ setups: setups.toSpliced(index, 0, setup) })),
      setSound: (sound) => set({ sound }),
      setNotifications: (notifications) => set({ notifications }),
      toggleFollowPointer: () =>
        set(({ followPointer }) => ({ followPointer: !followPointer })),
    }),
    {
      name: STORAGE_KEY,
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<LibraryStore>
        const setups = (stored.setups ?? []).map((setup) => ({
          ...setup,
          config: sanitizeConfig(setup.config),
        }))
        return { ...current, ...stored, setups }
      },
    },
  ),
)

// Other tabs may save setups too. Pick them up instead of overwriting them.
addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) void useLibrary.persist.rehydrate()
})
