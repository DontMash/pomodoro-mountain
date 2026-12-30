export const BIOME_IDS = [
  'alpine',
  'boreal',
  'desert',
  'arctic',
  'volcanic',
  'tropics',
] as const

export type BiomeId = (typeof BIOME_IDS)[number]

export type PropKind = 'conifer' | 'canopy' | 'boulder' | 'floe'

/** Width of the beaches in world units. */
export const SAND_WIDTH = 2.6

/** Points of interest where the breaks take place, as "Resting at the ...". */
export const STOP_LABELS = {
  hut: 'mountain hut',
  chapel: 'chapel',
  cairn: 'cairn',
  lookout: 'lookout tower',
  cabin: 'log cabin',
  camp: 'campfire',
  watchtower: 'watchtower',
  stoneCircle: 'stone circle',
  oasis: 'oasis',
  nomadTent: 'nomad tent',
  ruins: 'ruins',
  rockArch: 'rock arch',
  igloo: 'igloo',
  station: 'research station',
  inukshuk: 'inukshuk',
  iceSpires: 'ice spires',
  hotSpring: 'hot spring',
  obsidian: 'obsidian needles',
  observatory: 'observatory',
  basalt: 'basalt columns',
  stiltHut: 'stilt hut',
  temple: 'temple',
  hammock: 'hammock',
  stoneHead: 'stone head',
} as const

export type StopKind = keyof typeof STOP_LABELS

/** How a biome forms its ground. */
export interface Shape {
  /** 0 = smooth domes, 1 = sharply ridged. */
  ridges: number
  /** Strength of horizontal rock shelves, 0 to 1. */
  terraces: number
  /** Radius of a summit crater relative to the mountain, 0 for none. */
  crater: number
  /** Displayed elevation range of the summit in metres. */
  summitMetres: readonly [number, number]
}

export interface Biome {
  id: BiomeId
  label: string
  /** Which shadcn colour scheme the interface uses on top of this terrain. */
  scheme: 'light' | 'dark'
  /** Changes to the landscape's form. The seed alone decides the layout. */
  shape: Shape
  scene: {
    skyTop: string
    skyBottom: string
    /** Elevation tints from the shore to the summit. */
    bands: readonly [string, string, string, string, string]
    /** Relative elevations where bands 2 to 5 begin. */
    bandStops: readonly [number, number, number, number]
    steep: string
    contour: string
    waterShallow: string
    waterDeep: string
    waterLine: string
    /** The one saturated colour in every scene. */
    path: string
    pathCasing: string
    props: { kind: PropKind; color: string; density: number; upTo: number }
    /** Points of interest along the route, and what they are built from. */
    stops: {
      kinds: readonly StopKind[]
      wall: string
      roof: string
      stone: string
    }
  }
  ui: {
    panel: string
    foreground: string
    mutedForeground: string
    subtle: string
    border: string
    primaryForeground: string
  }
}

/**
 * The shore, the rivers, the route and the camera are laid out on the ground of
 * this biome, and every other biome takes them over. Were each to use its own
 * ground, choosing another biome would lead to another place.
 */
export const LAYOUT_BIOME: BiomeId = 'alpine'

export const BIOMES: Record<BiomeId, Biome> = {
  alpine: {
    id: 'alpine',
    label: 'Alpine',
    scheme: 'light',
    shape: { ridges: 0.85, terraces: 0, crater: 0, summitMetres: [2900, 4500] },
    scene: {
      skyTop: '#c9d6d8',
      skyBottom: '#dfe7e5',
      bands: ['#d3cfb8', '#a9bf9d', '#93ab92', '#b9beb9', '#f8faf9'],
      bandStops: [0.05, 0.27, 0.46, 0.68],
      steep: '#8f9a98',
      contour: '#3f524d',
      waterShallow: '#8fbfc2',
      waterDeep: '#4a8894',
      waterLine: '#e4f1f0',
      path: '#e0301b',
      pathCasing: '#ffffff',
      props: { kind: 'conifer', color: '#6d8f7a', density: 0.55, upTo: 0.42 },
      stops: {
        kinds: ['hut', 'chapel', 'cairn', 'lookout'],
        wall: '#f1ece0',
        roof: '#7a4a36',
        stone: '#8b9391',
      },
    },
    ui: {
      panel: '#fbfcfb',
      foreground: '#172321',
      mutedForeground: '#566562',
      subtle: '#e9efed',
      border: '#cfd9d6',
      primaryForeground: '#ffffff',
    },
  },
  boreal: {
    id: 'boreal',
    label: 'Boreal night',
    scheme: 'dark',
    shape: { ridges: 0.6, terraces: 0, crater: 0, summitMetres: [1400, 2400] },
    scene: {
      skyTop: '#0f1a26',
      skyBottom: '#1b2c3a',
      bands: ['#4d6264', '#2c4a4b', '#2a4350', '#3b5566', '#a5bccb'],
      bandStops: [0.05, 0.36, 0.6, 0.8],
      steep: '#22343f',
      contour: '#8fb0bb',
      waterShallow: '#28495a',
      waterDeep: '#132a3a',
      waterLine: '#6d97a8',
      path: '#ffb92e',
      pathCasing: '#101a24',
      props: { kind: 'conifer', color: '#1c3638', density: 1, upTo: 0.55 },
      stops: {
        kinds: ['cabin', 'camp', 'watchtower', 'stoneCircle'],
        wall: '#7d6a58',
        roof: '#3d3230',
        stone: '#6f828c',
      },
    },
    ui: {
      panel: '#131f2a',
      foreground: '#eaf1f4',
      mutedForeground: '#9db1bc',
      subtle: '#20303d',
      border: '#30434f',
      primaryForeground: '#1c1503',
    },
  },
  desert: {
    id: 'desert',
    label: 'Desert',
    scheme: 'light',
    shape: { ridges: 0.45, terraces: 0.75, crater: 0, summitMetres: [1600, 2800] },
    scene: {
      skyTop: '#ecc79b',
      skyBottom: '#f4dcb8',
      bands: ['#b9b487', '#e6bd85', '#d99f6c', '#c98459', '#dba679'],
      bandStops: [0.04, 0.24, 0.48, 0.74],
      steep: '#a9623f',
      contour: '#6b3a24',
      waterShallow: '#7fc0b2',
      waterDeep: '#3b8f8c',
      waterLine: '#e6f3e6',
      path: '#2438c9',
      pathCasing: '#fff4e0',
      props: { kind: 'boulder', color: '#b8764f', density: 0.35, upTo: 0.5 },
      stops: {
        kinds: ['oasis', 'nomadTent', 'ruins', 'rockArch'],
        wall: '#f3e2c0',
        roof: '#7a4028',
        stone: '#c08a5e',
      },
    },
    ui: {
      panel: '#fffaf1',
      foreground: '#2c1a10',
      mutedForeground: '#75563f',
      subtle: '#f6e6cd',
      border: '#e4cba6',
      primaryForeground: '#ffffff',
    },
  },
  arctic: {
    id: 'arctic',
    label: 'Arctic',
    scheme: 'light',
    shape: { ridges: 1, terraces: 0, crater: 0, summitMetres: [1700, 3200] },
    scene: {
      skyTop: '#b9cfe0',
      skyBottom: '#d6e4ee',
      bands: ['#bfd2df', '#d9e6ee', '#e6eff5', '#f1f6fa', '#ffffff'],
      bandStops: [0.04, 0.26, 0.5, 0.74],
      steep: '#93aec4',
      contour: '#4a6f8d',
      waterShallow: '#4f8aa8',
      waterDeep: '#1f5270',
      waterLine: '#cfe6f1',
      path: '#d5006d',
      pathCasing: '#ffffff',
      props: { kind: 'floe', color: '#eef5f9', density: 0.5, upTo: 0 },
      stops: {
        kinds: ['igloo', 'station', 'inukshuk', 'iceSpires'],
        wall: '#ffffff',
        roof: '#3f6680',
        stone: '#8ba6ba',
      },
    },
    ui: {
      panel: '#fafcfe',
      foreground: '#10222f',
      mutedForeground: '#4d6577',
      subtle: '#e4edf4',
      border: '#c5d6e3',
      primaryForeground: '#ffffff',
    },
  },
  volcanic: {
    id: 'volcanic',
    label: 'Volcanic',
    scheme: 'dark',
    shape: { ridges: 0.5, terraces: 0, crater: 0.13, summitMetres: [1900, 3800] },
    scene: {
      skyTop: '#2b2527',
      skyBottom: '#3d3434',
      bands: ['#211d1f', '#3a3233', '#4a3f3e', '#5c4e4a', '#7d6a62'],
      bandStops: [0.05, 0.3, 0.54, 0.78],
      steep: '#2c2526',
      contour: '#b59a8c',
      waterShallow: '#5c7f82',
      waterDeep: '#33525a',
      waterLine: '#a9c3c2',
      path: '#ff5b1f',
      pathCasing: '#171214',
      props: { kind: 'boulder', color: '#2a2325', density: 0.5, upTo: 0.6 },
      stops: {
        kinds: ['hotSpring', 'obsidian', 'observatory', 'basalt'],
        wall: '#cbb9ab',
        roof: '#6d5a55',
        stone: '#5a4c4a',
      },
    },
    ui: {
      panel: '#1f1a1b',
      foreground: '#f6efeb',
      mutedForeground: '#b9a8a0',
      subtle: '#332b2b',
      border: '#4a3f3e',
      primaryForeground: '#1d0a02',
    },
  },
  tropics: {
    id: 'tropics',
    label: 'Tropics',
    scheme: 'dark',
    shape: { ridges: 0.7, terraces: 0, crater: 0, summitMetres: [900, 2300] },
    scene: {
      skyTop: '#7cc4c4',
      skyBottom: '#a9dcd4',
      bands: ['#efdcab', '#5c9f74', '#458862', '#377557', '#5f8d70'],
      bandStops: [0.07, 0.34, 0.6, 0.84],
      steep: '#2d6150',
      contour: '#0f3d34',
      waterShallow: '#4cc0b8',
      waterDeep: '#12839a',
      waterLine: '#dff6ee',
      path: '#ffdf1b',
      pathCasing: '#0c3330',
      props: { kind: 'canopy', color: '#3b7a59', density: 0.9, upTo: 0.6 },
      stops: {
        kinds: ['stiltHut', 'temple', 'hammock', 'stoneHead'],
        wall: '#e8d3a0',
        roof: '#a8794a',
        stone: '#a9b4a0',
      },
    },
    ui: {
      panel: '#0e3532',
      foreground: '#eefaf5',
      mutedForeground: '#a3cbc1',
      subtle: '#1a4844',
      border: '#2a5c57',
      primaryForeground: '#1b1a00',
    },
  },
}
