import {
  BadgeCheck,
  CalendarCheck,
  CalendarClock,
  ReceiptText,
  SlidersHorizontal,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import basketballImage from '../assets/images/basketball.webp'
import footballImage from '../assets/images/football.webp'
import futsalImage from '../assets/images/futsal.webp'
import heroImage from '../assets/images/hero.webp'
import tennisImage from '../assets/images/tennis.webp'
import volleyballImage from '../assets/images/volleyball.webp'

export type NavLink = {
  label: string
  href: string
}

export type Sport = {
  name: string
  slug: string
  count: string
  description: string
  image: string
  alt: string
  featured?: boolean
}

export type Stat = {
  value: string
  label: string
}

export type Step = {
  number: string
  title: string
  description: string
  icon: LucideIcon
}

export type Feature = {
  title: string
  description: string
  icon: LucideIcon
  accent?: boolean
}

export type FooterColumn = {
  title: string
  links: NavLink[]
}

export const images = {
  hero: heroImage,
  heroAlt:
    'A floodlit outdoor football pitch with freshly cut green grass at dusk',
}

export const navLinks: NavLink[] = [
  { label: 'Sports', href: '#sports' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Contact', href: '#contact' },
]

export const heroStats: Stat[] = [
  { value: '120+', label: 'Verified venues' },
  { value: '34k', label: 'Games booked' },
  { value: '24', label: 'Cities covered' },
  { value: '4.9/5', label: 'Player rating' },
]

export const sports: Sport[] = [
  {
    name: 'Football',
    slug: 'football',
    count: '48 pitches',
    description:
      'From five-a-side cages to full-size floodlit pitches, ready for your next match.',
    image: footballImage,
    alt: 'Green football pitch with white markings viewed from above',
    featured: true,
  },
  {
    name: 'Futsal',
    slug: 'futsal',
    count: '32 courts',
    description:
      'Fast indoor courts with quality flooring, lighting, and changing rooms.',
    image: futsalImage,
    alt: 'Indoor futsal court with a football on the floor',
  },
  {
    name: 'Basketball',
    slug: 'basketball',
    count: '25 courts',
    description:
      'Pickup games, league practice, or a weekend shootaround.',
    image: basketballImage,
    alt: 'Outdoor basketball court and hoop at sunset',
  },
  {
    name: 'Volleyball',
    slug: 'volleyball',
    count: '20 courts',
    description:
      'Indoor and beach courts for casual rallies and competitive play.',
    image: volleyballImage,
    alt: 'Volleyball net on a sand court',
  },
  {
    name: 'Tennis',
    slug: 'tennis',
    count: '28 courts',
    description:
      'Hard, clay, and indoor courts with lights for evening sessions.',
    image: tennisImage,
    alt: 'Tennis court with a net and green surface',
  },
]

export const steps: Step[] = [
  {
    number: '01',
    title: 'Find your spot',
    description:
      'Search verified venues by sport, neighborhood, surface, and amenities. Every listing is reviewed by our team.',
    icon: CalendarClock,
  },
  {
    number: '02',
    title: 'Pick your slot',
    description:
      'See live availability and clear hourly rates, including weekend pricing. No phone calls, no guesswork.',
    icon: SlidersHorizontal,
  },
  {
    number: '03',
    title: 'Lock it in',
    description:
      'Confirm in seconds. Your booking is saved instantly, with all the details ready when you arrive.',
    icon: Zap,
  },
]

export const features: Feature[] = [
  {
    title: 'Live availability',
    description:
      'Real open slots for every pitch, updated the moment a booking comes in.',
    icon: CalendarClock,
    accent: true,
  },
  {
    title: 'Verified venues',
    description:
      'Every venue is checked for quality, facilities, and accurate photos.',
    icon: BadgeCheck,
  },
  {
    title: 'Transparent pricing',
    description:
      'Clear hourly rates, including weekend pricing. No surprises at checkout.',
    icon: ReceiptText,
  },
  {
    title: 'Smart filters',
    description:
      'Filter by sport, surface, price, lighting, parking, and more.',
    icon: SlidersHorizontal,
  },
  {
    title: 'Instant confirmation',
    description:
      'Your slot is locked in immediately, with details ready to share.',
    icon: Zap,
  },
  {
    title: 'Easy management',
    description:
      'View or cancel upcoming games from any device, with your booking history in one place.',
    icon: CalendarCheck,
  },
]

export const footerColumns: FooterColumn[] = [
  {
    title: 'Explore',
    links: [
      { label: 'Find a venue', href: '/venues' },
      { label: 'Sports', href: '#sports' },
      { label: 'How it works', href: '#how-it-works' },
      { label: 'Features', href: '#features' },
    ],
  },
  {
    title: 'Players',
    links: [
      { label: 'Log in', href: '/login' },
      { label: 'Create account', href: '/signup' },
      { label: 'My bookings', href: '/bookings' },
      { label: 'Help centre', href: '/help' },
    ],
  },
  {
    title: 'For venues',
    links: [
      { label: 'List your venue', href: '/partners' },
      { label: 'Manager login', href: '/manager/login' },
      { label: 'Partner guidelines', href: '/partners/guidelines' },
      { label: 'Contact us', href: '#contact' },
    ],
  },
]
