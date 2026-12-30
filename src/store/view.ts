import { create } from 'zustand'

interface ViewStore {
  panelOpen: boolean
  /** Shows the whole terrain instead of the stretch around the marker. */
  overview: boolean
  /** Pixels covered by the interface, so the scene can centre in the rest. */
  covered: { left: number; right: number; bottom: number }
  setPanelOpen: (panelOpen: boolean) => void
  toggleOverview: () => void
  setCovered: (covered: ViewStore['covered']) => void
}

export const useView = create<ViewStore>()((set) => ({
  panelOpen: false,
  overview: false,
  covered: { left: 0, right: 0, bottom: 0 },
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  toggleOverview: () => set(({ overview }) => ({ overview: !overview })),
  setCovered: (covered) => set({ covered }),
}))
