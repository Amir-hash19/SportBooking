import type { ReactNode } from 'react'

import { Footer } from '../layout/Footer'
import { Navbar } from '../layout/Navbar'
import { Container } from '../ui/Container'

export function DiscoveryPageLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="min-h-dvh bg-cream pb-20 pt-28">
        <Container>{children}</Container>
      </main>
      <Footer />
    </>
  )
}
