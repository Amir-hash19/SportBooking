type LogoProps = {
  tone?: 'dark' | 'light'
  className?: string
  href?: string
}

export function Logo({ tone = 'dark', className = '', href = '#top' }: LogoProps) {
  const isLight = tone === 'light'

  return (
    <a
      href={href}
      className={`group inline-flex items-center gap-2.5 ${className}`}
      aria-label="SportBooking — home"
    >
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-[0.85rem] transition-transform duration-300 group-hover:-rotate-6 ${
          isLight ? 'bg-lime text-ink' : 'bg-ink text-lime'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="size-6"
        >
          <rect x="4" y="7" width="24" height="18" rx="3" />
          <path d="M16 7v18" opacity=".45" />
          <circle cx="16" cy="16" r="3.5" />
        </svg>
      </span>
      <span
        className={`font-display text-[1.35rem] font-extrabold tracking-[-0.03em] ${
          isLight ? 'text-cream' : 'text-ink'
        }`}
      >
        Sport
        <span className={isLight ? 'font-medium text-cream/65' : 'font-medium text-moss'}>
          Booking
        </span>
        <span
          className={`ml-0.5 inline-block size-1.5 rounded-full align-middle ${
            isLight ? 'bg-lime' : 'bg-leaf'
          }`}
          aria-hidden="true"
        />
      </span>
    </a>
  )
}
