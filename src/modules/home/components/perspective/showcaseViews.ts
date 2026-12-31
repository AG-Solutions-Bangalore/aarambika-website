import { DAY, HALL, NIGHT, OVERVIEW, ROOF, SITE_META } from '../../../../constant/site'
import { hallCover, type Hall } from '../../../../lib/api'

export type SpaceView = {
  id: string
  number: string
  label: string
  title: string
  lines: { text: string; em?: boolean }[]
  meta: string
  src: string
  imageAlt: string
  href: string
  cta: string
  text: string
}

type SpaceDefinition = Omit<SpaceView, 'number' | 'title' | 'lines'> & {
  heading: [string, string]
  match: RegExp
}

const spaces: SpaceDefinition[] = [
  {
    id: 'grand-hall',
    label: 'Grand Hall',
    heading: ['Grand', 'Convention Hall'],
    match: /^(?!.*dining).*(grand.*hall|convention.*hall|^hall$)/i,
    meta: 'Up to 400 guests, including dining',
    src: HALL,
    imageAlt: 'Daylight across the vaulted timber ceiling of the convention hall.',
    href: '/spaces/hall',
    cta: 'Explore the hall',
    text: 'A 30-foot vaulted ceiling rises over the hall. Two private green rooms with attached restrooms give families a place to prepare.',
  },
  {
    id: 'rooftop-garden',
    label: 'Rooftop Garden',
    heading: ['Rooftop Garden', 'Event Space'],
    match: /^(?!.*dining).*(roof|terrace)/i,
    meta: 'Open-air terrace',
    src: ROOF,
    imageAlt: 'An open terrace surrounded by planting at golden hour.',
    href: '/spaces/roof-garden',
    cta: 'Explore the rooftop',
    text: 'Gather on the garden terrace for an open-air ceremony or an evening reception. The team can help you plan seating for your guests.',
  },
  {
    id: 'main-dining',
    label: 'Main Dining',
    heading: ['Main', 'Dining Area'],
    match: /^(?!.*(roof|terrace)).*dining/i,
    meta: 'Included with the hall',
    src: DAY,
    imageAlt: 'The dining pavilion in daylight.',
    href: '/dining',
    cta: 'Explore dining',
    text: 'Bring guests together for a meal after the ceremony. Main dining comes with the Grand Convention Hall, and your proposal includes the seating layout.',
  },
  {
    id: 'rooftop-dining',
    label: 'Rooftop Dining',
    heading: ['Rooftop', 'Dining Area'],
    match: /^(?=.*(roof|terrace)).*dining/i,
    meta: 'Separate dining space',
    src: NIGHT,
    imageAlt: 'The dining pavilion lit up at dusk.',
    href: '/dining',
    cta: 'Explore dining',
    text: 'Plan a meal on the rooftop. If you’d like to host your ceremony in the rooftop garden too, select both spaces in your request.',
  },
  {
    id: 'pergola',
    label: 'Pergola',
    heading: ['Pergola / Gazebo', 'Seating Area'],
    match: /pergola|gazebo/i,
    meta: 'Up to 15 guests',
    src: '/images/pergola-detail.jpg',
    imageAlt: 'A shaded seating area beneath the timber pergola.',
    href: '/gallery?category=gardens',
    cta: 'View garden photos',
    text: 'Settle beneath the carved timber pergola for a quiet conversation or a small family gathering. You can request this garden corner for up to 15 guests.',
  },
  {
    id: 'entire-property',
    label: 'Entire Property',
    heading: ['Entire', 'Property'],
    match: /entire property|whole venue|full property/i,
    meta: SITE_META.location,
    src: OVERVIEW,
    imageAlt: 'An overview of the Aarambika grounds.',
    href: '/about',
    cta: 'Explore Aarambika',
    text: 'Plan your celebration across the hall, gardens and dining areas. Ask the team about availability and how guests can move between spaces throughout the day.',
  },
]

export function buildViews(halls: Hall[]): SpaceView[] {
  return spaces.map(({ heading, match, ...space }, index) => ({
    ...space,
    number: String(index + 1).padStart(2, '0'),
    title: heading.join(' '),
    lines: [{ text: heading[0] }, { text: heading[1], em: true }],
    src: hallCover(halls.find(hall => match.test(hall.hall)), space.src),
  }))
}
