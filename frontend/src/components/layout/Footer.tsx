import { Clock, Mail, MapPin, Phone } from 'lucide-react'

import { footerColumns } from '../../data/landing'
import { Container } from '../ui/Container'
import { Logo } from '../ui/Logo'
import {
  FacebookIcon,
  InstagramIcon,
  YoutubeIcon,
} from '../ui/SocialIcons'

const socialLinks = [
  { label: 'Instagram', href: 'https://instagram.com', icon: InstagramIcon },
  { label: 'Facebook', href: 'https://facebook.com', icon: FacebookIcon },
  { label: 'YouTube', href: 'https://youtube.com', icon: YoutubeIcon },
]

const legalLinks = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Cookies', href: '/cookies' },
]

const currentYear = new Date().getFullYear()

export function Footer() {
  return (
    <footer
      id="contact"
      className="relative scroll-mt-24 overflow-hidden bg-ink text-cream"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-lime/10 blur-3xl"
      />

      <Container className="relative">
        <div className="grid gap-14 py-16 lg:grid-cols-[1.1fr_1.9fr] lg:gap-20 lg:py-20">
          <div>
            <Logo tone="light" />
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-cream/60">
              The simplest way to find and book quality sports facilities near
              you. Less admin, more game time.
            </p>

            <div className="mt-7 flex items-center gap-2.5">
              {socialLinks.map(({ label, href, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={label}
                  className="grid size-10 place-items-center rounded-full border border-cream/15 text-cream/70 transition-colors hover:border-lime/40 hover:bg-cream/5 hover:text-lime"
                >
                  <Icon className="size-4" />
                </a>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
            {footerColumns.map((column) => (
              <div key={column.title}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-cream/55">
                  {column.title}
                </h3>
                <ul className="mt-5 space-y-1">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        className="inline-block py-1.5 text-sm text-cream/65 transition-colors hover:text-lime"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-6 border-t border-cream/10 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <a
            href="mailto:hello@sportbooking.com"
            className="group flex items-start gap-3"
          >
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-cream/5 text-lime">
              <Mail className="size-4" />
            </span>
            <span>
              <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-cream/55">
                Email
              </span>
              <span className="mt-1 block text-sm text-cream/75 transition-colors group-hover:text-lime">
                hello@sportbooking.com
              </span>
            </span>
          </a>

          <a href="tel:+14155550134" className="group flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-cream/5 text-lime">
              <Phone className="size-4" />
            </span>
            <span>
              <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-cream/55">
                Phone
              </span>
              <span className="mt-1 block text-sm text-cream/75 transition-colors group-hover:text-lime">
                +1 (415) 555-0134
              </span>
            </span>
          </a>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-cream/5 text-lime">
              <MapPin className="size-4" />
            </span>
            <div>
              <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-cream/55">
                Visit
              </span>
              <span className="mt-1 block text-sm text-cream/75">
                660 Market Street, San Francisco, CA
              </span>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-cream/5 text-lime">
              <Clock className="size-4" />
            </span>
            <div>
              <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-cream/55">
                Support
              </span>
              <span className="mt-1 block text-sm text-cream/75">
                Every day, 8:00 – 22:00
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-cream/10 py-6 text-xs text-cream/55 sm:flex-row sm:items-center sm:justify-between">
          <p>© {currentYear} SportBooking. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {legalLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="transition-colors hover:text-cream/70"
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </Container>
    </footer>
  )
}
