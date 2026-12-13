import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { CtaSection } from '../components/sections/CtaSection'
import { FeaturesSection } from '../components/sections/FeaturesSection'
import { Hero } from '../components/sections/Hero'
import { HowItWorks } from '../components/sections/HowItWorks'
import { SportsSection } from '../components/sections/SportsSection'
import { usePageTitle } from '../hooks/usePageTitle'

export function LandingPage() {
  usePageTitle('SportBooking — Book sports pitches and courts near you')

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <SportsSection />
        <HowItWorks />
        <FeaturesSection />
        <CtaSection />
      </main>
      <Footer />
    </>
  )
}
