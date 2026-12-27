export interface JournalEssay {
  id: string
  issue: string
  date: string
  title: string
  excerpt: string
  readTime: string
  body: string[]
  accentColor: string
}

export const JOURNAL_ESSAYS: JournalEssay[] = [
  {
    id: 'color-as-architecture',
    issue: 'No. 08',
    date: 'Autumn 2026',
    title: 'When a canvas tints the plaster beside it',
    excerpt: 'Why curved white walls amplify reflected pigment differently than straight museum corridors.',
    readTime: '4 min read',
    accentColor: '#67c2c4',
    body: [
      'A straight corridor isolates each painting inside its own rectangular silence. Bend the wall gently on a twenty-meter radius and something stranger happens: light bouncing off cadmium yellow, seafoam teal, and blush rose begins overlapping in mid-air before it ever reaches the terrazzo floor.',
      'When we planned the Bloxx exhibition hall, we removed baseboards, track glare, and heavy signage. What remained was matte lime plaster beneath angled north-facing skylights—a neutral bowl tuned specifically to catch the secondary bounce of thick impasto oil.',
      'Every frame you switch on the wall changes that conversation subtly. Raw white oak warms the halo into honey; ebonized ash draws a razor border that makes bright citrus vibrate harder; unframed linen lets pigment spill uninterrupted straight onto the curve.',
    ],
  },
  {
    id: 'short-lives-thick-paint',
    issue: 'No. 07',
    date: 'Summer 2026',
    title: 'Painting things that bruise by Tuesday',
    excerpt: 'Inside seven European studios where market fruit sits for two hours and becomes oil paint by noon.',
    readTime: '5 min read',
    accentColor: '#e6844b',
    body: [
      'Peaches lose their bloom in a single warm afternoon. Cut figs fold inward before sunset. That urgency is exactly what keeps contemporary fruit still-life from feeling polite or dusty.',
      'Across Lyon, Palermo, Tangier, and Oslo, our roster works from real tables—never composites. Brushes stay broad so the eye reads gesture before botany: one curved ridge of zinc white becomes the wet gloss of a cherry; a diagonal knife scrape turns into a tablecloth stripe.',
      'Printed at generous scale on 310 gsm cotton rag with archival pigment inks, those ridges preserve crisp micro-shadows even under soft domestic daylight.',
    ],
  },
  {
    id: 'terrazzo-and-daylight',
    issue: 'No. 06',
    date: 'Spring 2026',
    title: 'Why gallery floors should never be pure white',
    excerpt: 'A brief note on speckled stone aggregates, low gloss reflections, and visual rest.',
    readTime: '3 min read',
    accentColor: '#e795a3',
    body: [
      'Walk long enough through high-gloss white epoxy and your eyes grow tired before the third room. A warm lime terrazzo speckled with rose marble, pale ochre, slate, and cream stone anchors bright canvases without competing with them.',
      'Its satin polish pulls just enough tinted reflection from the hung works to ground each painting physically—reminding you that art shares gravity and room tone with the furniture around it.',
    ],
  },
  {
    id: 'choosing-the-right-proportion',
    issue: 'No. 05',
    date: 'Winter 2026',
    title: '40 × 50, 60 × 75, or 80 × 100: hanging by sightline',
    excerpt: 'Practical notes on wall breathing room, oak molding width, and pairing two works across a corner.',
    readTime: '4 min read',
    accentColor: '#7eb7dc',
    body: [
      'Most homes hang prints one size too small for the wall holding them. The 40 × 50 cm edition shines in reading nooks, entry alcoves, and kitchen shelves where viewers stand within arm’s reach.',
      'Our gallery default—60 × 75 cm—strikes the easiest proportion over a sideboard or desk, keeping roughly a third of the wall open on each side. Choose 80 × 100 cm when a single canvas anchors a dining wall and let its color spill act as the room’s quiet focal light.',
    ],
  },
]

export const GALLERY_INFO = {
  addressLine1: '14 Bredgade, Courtyard B',
  addressLine2: '1260 Copenhagen K',
  hours: [
    { days: 'Tue — Fri', time: '11:00 — 18:30' },
    { days: 'Saturday', time: '10:00 — 17:00' },
    { days: 'Sunday', time: '12:00 — 16:00' },
    { days: 'Monday', time: 'By private appointment' },
  ],
  email: 'hello@bloxxgallery.example',
  phone: '+45 33 14 28 90',
  shippingNote: 'Archival prints ship flat or custom-crated worldwide within 4–7 business days. Every framed edition arrives wired and ready to hang.',
}
