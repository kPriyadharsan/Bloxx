export type FrameId = 'oak' | 'black' | 'white' | 'walnut' | 'brass' | 'none'

export type SizeId = 'sm' | 'md' | 'lg'

export type WallSide = 'right' | 'left'

export interface SizeOption {
  id: SizeId
  label: string
  shortLabel: string
  widthCm: number
  heightCm: number
  /** Scale multiplier relative to default 60x75 cm canvas */
  scale: number
  /** Price adder relative to artwork basePrice (40x50 unframed) */
  priceDelta: number
}

export interface FrameOption {
  id: FrameId
  name: string
  swatchHex: string
  ringHex?: string
  priceDelta: number
  roughness: number
  metalness: number
  moldingWidth: number
  moldingDepth: number
  description: string
  materialSpec: string
}

export interface Artwork {
  id: string
  slug: string
  title: string
  artist: string
  artistCity: string
  year: number
  medium: string
  edition: string
  description: string
  mood: 'warm' | 'cool' | 'botanical' | 'blush'
  image: string
  /** Dominant luminous halo color projected on the curved white gallery wall */
  spillColor: string
  /** Secondary edge bounce color for rich painterly light falloff */
  secondaryColor: string
  /** Floor tint color cast onto terrazzo directly below the painting */
  floorColor: string
  /** Base price for 40 × 50 cm unframed edition (USD) */
  basePrice: number
  wall: WallSide
  /** Centerline angle along the curved gallery arc (radians) */
  phi: number
  /** Order index when strolling or clicking arrows (0..11) */
  order: number
  /** True when uploaded or added by a user via Admin control */
  isCustom?: boolean
  /** Admin hidden state (excluded from 3D loop & List view until restored) */
  isHidden?: boolean
  /** Default frame finish selected in Admin control */
  defaultFrame?: FrameId
  /** Preferred wall side placement when hung in the gallery */
  preferredWall?: 'auto' | WallSide
}

export interface ArtistProfile {
  name: string
  city: string
  born: number
  bio: string
  statement: string
  studio: string
}

export const SIZE_OPTIONS: SizeOption[] = [
  {
    id: 'sm',
    label: '40 × 50 cm',
    shortLabel: '40 × 50',
    widthCm: 40,
    heightCm: 50,
    scale: 0.78,
    priceDelta: 0,
  },
  {
    id: 'md',
    label: '60 × 75 cm',
    shortLabel: '60 × 75',
    widthCm: 60,
    heightCm: 75,
    scale: 1.0,
    priceDelta: 48,
  },
  {
    id: 'lg',
    label: '80 × 100 cm',
    shortLabel: '80 × 100',
    widthCm: 80,
    heightCm: 100,
    scale: 1.24,
    priceDelta: 108,
  },
]

export const FRAME_OPTIONS: FrameOption[] = [
  {
    id: 'oak',
    name: 'Oak',
    swatchHex: '#a97b52',
    priceDelta: 29,
    roughness: 0.68,
    metalness: 0.02,
    moldingWidth: 0.068,
    moldingDepth: 0.062,
    description: 'Kiln-dried European white oak with a hand-rubbed matte beeswax finish.',
    materialSpec: 'Solid FSC white oak · 28 mm face · natural wax',
  },
  {
    id: 'black',
    name: 'Black',
    swatchHex: '#201f1d',
    priceDelta: 29,
    roughness: 0.56,
    metalness: 0.04,
    moldingWidth: 0.062,
    moldingDepth: 0.06,
    description: 'Deep ebonized ash that sharpens saturated impasto pigments against white plaster.',
    materialSpec: 'Ebonized ash · 24 mm face · low-sheen lacquer',
  },
  {
    id: 'white',
    name: 'White',
    swatchHex: '#f1eee8',
    ringHex: '#cfcac1',
    priceDelta: 24,
    roughness: 0.52,
    metalness: 0.0,
    moldingWidth: 0.064,
    moldingDepth: 0.06,
    description: 'Gallery-matched satin chalk maple that lets the painted edge float into the wall.',
    materialSpec: 'Gessoed maple · 25 mm face · satin mineral coat',
  },
  {
    id: 'walnut',
    name: 'Walnut',
    swatchHex: '#593c28',
    priceDelta: 38,
    roughness: 0.58,
    metalness: 0.03,
    moldingWidth: 0.072,
    moldingDepth: 0.064,
    description: 'Oiled American black walnut milled with crisp gallery splines at each miter.',
    materialSpec: 'Solid black walnut · 30 mm face · tung oil finish',
  },
  {
    id: 'brass',
    name: 'Brass',
    swatchHex: '#bfa163',
    priceDelta: 52,
    roughness: 0.28,
    metalness: 0.86,
    moldingWidth: 0.046,
    moldingDepth: 0.058,
    description: 'Slender brushed architectural brass leafed over seasoned hardwood core.',
    materialSpec: 'Brushed brass over limewood · 18 mm face',
  },
  {
    id: 'none',
    name: 'No Frame',
    swatchHex: 'transparent',
    priceDelta: 0,
    roughness: 0.92,
    metalness: 0.0,
    moldingWidth: 0,
    moldingDepth: 0.048,
    description: 'Archival gallery-wrapped cotton canvas stretched taut across deep kiln-dried bars.',
    materialSpec: '410 gsm Belgian linen blend · 48 mm deep wrap',
  },
]

export const ARTWORKS: Artwork[] = [
  {
    id: 'cluster-study',
    slug: 'cluster-study',
    title: 'Cluster Study',
    artist: 'Vera Halvorsen',
    artistCity: 'Oslo',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'The last bunch of autumn, hung high where the afternoon catches every skin.',
    mood: 'warm',
    image: '/artworks/grapes.jpg',
    spillColor: '#e8c45e',
    secondaryColor: '#9b59b6',
    floorColor: '#dcb967',
    basePrice: 82,
    wall: 'right',
    phi: 0.06,
    order: 0,
  },
  {
    id: 'velvet-peaches',
    slug: 'velvet-peaches',
    title: 'Velvet Peaches',
    artist: 'Ines Lindqvist',
    artistCity: 'Gothenburg',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Ripe for exactly one quiet afternoon beside an open kitchen window.',
    mood: 'cool',
    image: '/artworks/peaches.jpg',
    spillColor: '#67c2c4',
    secondaryColor: '#ef8e6f',
    floorColor: '#7bc3c2',
    basePrice: 84,
    wall: 'left',
    phi: 0.16,
    order: 1,
  },
  {
    id: 'morning-tulips',
    slug: 'morning-tulips',
    title: 'Morning Tulips',
    artist: 'Clara Deschamps',
    artistCity: 'Lyon',
    year: 2026,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Five stems from the corner stand, arranged before the water settled.',
    mood: 'cool',
    image: '/artworks/tulips.jpg',
    spillColor: '#6e8ed6',
    secondaryColor: '#36b5ae',
    floorColor: '#7f9ad6',
    basePrice: 86,
    wall: 'right',
    phi: 0.225,
    order: 2,
  },
  {
    id: 'citrus-blossom',
    slug: 'autumn-apple',
    title: 'Autumn Apple',
    artist: 'Clara Deschamps',
    artistCity: 'Lyon',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Crisp crimson orchard skin split clean over pale cream against deep emerald.',
    mood: 'botanical',
    image: '/artworks/oranges.jpg',
    spillColor: '#2c9382',
    secondaryColor: '#d95344',
    floorColor: '#48a492',
    basePrice: 84,
    wall: 'right',
    phi: 0.39,
    order: 3,
  },
  {
    id: 'high-summer',
    slug: 'high-summer',
    title: 'High Summer',
    artist: 'Noor Bakkali',
    artistCity: 'Tangier',
    year: 2026,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Cold rind, bright seeds, and two limes left rolling across the plaster.',
    mood: 'blush',
    image: '/artworks/watermelon.jpg',
    spillColor: '#d98a98',
    secondaryColor: '#5ca95b',
    floorColor: '#d998a2',
    basePrice: 80,
    wall: 'left',
    phi: 0.44,
    order: 4,
  },
  {
    id: 'summer-cherries',
    slug: 'summer-cherries',
    title: 'Summer Cherries',
    artist: 'Mateo Roldan',
    artistCity: 'Valencia',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Short stems tangled on striped linen, gone faster than the light.',
    mood: 'blush',
    image: '/artworks/cherries.jpg',
    spillColor: '#e795a3',
    secondaryColor: '#cc3b48',
    floorColor: '#e59ca7',
    basePrice: 78,
    wall: 'right',
    phi: 0.555,
    order: 5,
  },
  {
    id: 'orchard-pears',
    slug: 'orchard-pears',
    title: 'Orchard Pears',
    artist: 'Sabine Lindholm',
    artistCity: 'Aarhus',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Two leaning forms trading golden highlights against a warm terracotta wall.',
    mood: 'warm',
    image: '/artworks/pears.jpg',
    spillColor: '#e6844b',
    secondaryColor: '#b7bf4a',
    floorColor: '#e59560',
    basePrice: 76,
    wall: 'right',
    phi: 0.72,
    order: 6,
  },
  {
    id: 'blood-orange',
    slug: 'blood-orange',
    title: 'Blood Orange',
    artist: 'Tomas Ferraro',
    artistCity: 'Palermo',
    year: 2026,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Halved deep crimson flesh resting cool inside a cobalt glaze.',
    mood: 'warm',
    image: '/artworks/blood-orange.jpg',
    spillColor: '#d96f5d',
    secondaryColor: '#5c78bc',
    floorColor: '#d88572',
    basePrice: 86,
    wall: 'left',
    phi: 0.74,
    order: 7,
  },
  {
    id: 'split-figs',
    slug: 'split-figs',
    title: 'Split Figs',
    artist: 'Noor Bakkali',
    artistCity: 'Tangier',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Dark velvet skin opened gently to rose seeds over muted sage.',
    mood: 'botanical',
    image: '/artworks/figs.jpg',
    spillColor: '#83b582',
    secondaryColor: '#8c4c76',
    floorColor: '#91bc8e',
    basePrice: 80,
    wall: 'right',
    phi: 0.885,
    order: 8,
  },
  {
    id: 'plum-evening',
    slug: 'plum-evening',
    title: 'Plum Evening',
    artist: 'Sabine Lindholm',
    artistCity: 'Aarhus',
    year: 2026,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Damson bloom folded into ochre cloth as the skylight turns cool.',
    mood: 'cool',
    image: '/artworks/plums.jpg',
    spillColor: '#8f81c4',
    secondaryColor: '#cfa057',
    floorColor: '#9f92cc',
    basePrice: 82,
    wall: 'left',
    phi: 1.02,
    order: 9,
  },
  {
    id: 'seed-and-shell',
    slug: 'seed-and-shell',
    title: 'Seed & Shell',
    artist: 'Mateo Roldan',
    artistCity: 'Valencia',
    year: 2025,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Broken chambers packed tight with light, painted on rose-washed linen.',
    mood: 'blush',
    image: '/artworks/pomegranate.jpg',
    spillColor: '#df8896',
    secondaryColor: '#bd3442',
    floorColor: '#de98a2',
    basePrice: 82,
    wall: 'right',
    phi: 1.05,
    order: 10,
  },
  {
    id: 'amalfi-study',
    slug: 'amalfi-study',
    title: 'Amalfi Study',
    artist: 'Tomas Ferraro',
    artistCity: 'Palermo',
    year: 2026,
    medium: 'Giclée on archival cotton rag',
    edition: 'Open studio edition',
    description: 'Dimpled rind and chalk shadow under a powdery morning sky.',
    mood: 'cool',
    image: '/artworks/lemons.jpg',
    spillColor: '#7eb7dc',
    secondaryColor: '#edd047',
    floorColor: '#8fc0e0',
    basePrice: 78,
    wall: 'right',
    phi: 1.215,
    order: 11,
  },
]

export const ARTISTS: ArtistProfile[] = [
  {
    name: 'Clara Deschamps',
    city: 'Lyon',
    born: 1989,
    studio: 'Croix-Rousse',
    bio: 'Trained as a botanical draftsman before trading fine graphite for wide hog-bristle brushes, Clara paints morning market produce straight from brown paper bags before the dew fades.',
    statement: 'Color behaves best when it still remembers the crate it arrived in.',
  },
  {
    name: 'Vera Halvorsen',
    city: 'Oslo',
    born: 1986,
    studio: 'Grünerløkka',
    bio: 'Working in thick northern-light impasto, Vera builds high-chroma grounds first and lets fruit sit almost architecturally across the surface with generous shadow halos.',
    statement: 'A painting should throw its mood two feet past the frame.',
  },
  {
    name: 'Ines Lindqvist',
    city: 'Gothenburg',
    born: 1991,
    studio: 'Majorna',
    bio: 'Ines favors quiet pairings—one saucer, three peaches, an unvarnished wall tone. Her palette knives leave tactile ridges designed to catch shifting daylight through the day.',
    statement: 'Softness needs a sharp edge of pigment to hold its calm.',
  },
  {
    name: 'Mateo Roldan',
    city: 'Valencia',
    born: 1984,
    studio: 'El Cabanyal',
    bio: 'Painting on coarse linen stretched tightly by hand, Mateo celebrates kitchen abundance—cherries on ticking stripe, split pomegranates, stains left intentionally luminous.',
    statement: 'Every still life is really a portrait of a table ten minutes too early.',
  },
  {
    name: 'Sabine Lindholm',
    city: 'Aarhus',
    born: 1990,
    studio: 'Latinerkvarteret',
    bio: 'Sabine balances Nordic restraint with saturated underpainting, pairing chartreuse pears and indigo plums against warm saffron and periwinkle washes.',
    statement: 'When the background hums loudly enough, the fruit can stand completely still.',
  },
  {
    name: 'Noor Bakkali',
    city: 'Tangier',
    born: 1993,
    studio: 'Marshan',
    bio: 'Drawing from courtyard tilework and midday shade, Noor paints crisp wedges of melon and halved figs surrounded by airy mineral greens and chalk blush tones.',
    statement: 'Light in a white corridor steals every hue it walks past.',
  },
  {
    name: 'Tomas Ferraro',
    city: 'Palermo',
    born: 1987,
    studio: 'Kalsa',
    bio: 'Born near coastal citrus groves, Tomas works in fast wet-on-wet sessions focusing exclusively on lemons, blood oranges, and glazed terracotta shadows.',
    statement: 'Citrus carries sunlight indoors better than glass.',
  },
]

export function getSizeOption(id: SizeId): SizeOption {
  return SIZE_OPTIONS.find((s) => s.id === id) ?? SIZE_OPTIONS[1]
}

export function getFrameOption(id: FrameId): FrameOption {
  return FRAME_OPTIONS.find((f) => f.id === id) ?? FRAME_OPTIONS[0]
}

export function computePrice(artwork: Artwork, sizeId: SizeId, frameId: FrameId): number {
  const size = getSizeOption(sizeId)
  const frame = getFrameOption(frameId)
  return artwork.basePrice + size.priceDelta + frame.priceDelta
}

export function getArtworkById(id: string, list: Artwork[] = ARTWORKS): Artwork | undefined {
  return list.find((a) => a.id === id)
}
