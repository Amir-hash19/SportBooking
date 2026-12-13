import type { ReactNode } from 'react'

type SectionHeadingProps = {
  eyebrow?: string
  title: ReactNode
  description?: string
  align?: 'left' | 'center'
  tone?: 'dark' | 'light'
  className?: string
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  tone = 'dark',
  className = '',
}: SectionHeadingProps) {
  const isCenter = align === 'center'
  const isLight = tone === 'light'

  return (
    <div
      className={`flex flex-col ${
        isCenter ? 'items-center text-center' : 'items-start'
      } ${className}`}
    >
      {eyebrow ? (
        <span
          className={`mb-5 inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] ${
            isLight ? 'text-lime' : 'text-moss'
          }`}
        >
          <span
            className={`h-px w-7 ${isLight ? 'bg-lime/70' : 'bg-moss/50'}`}
            aria-hidden="true"
          />
          {eyebrow}
        </span>
      ) : null}

      <h2
        className={`font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-balance sm:text-4xl lg:text-[2.9rem] ${
          isLight ? 'text-cream' : 'text-ink'
        }`}
      >
        {title}
      </h2>

      {description ? (
        <p
          className={`mt-5 max-w-2xl text-base leading-relaxed sm:text-lg ${
            isLight ? 'text-cream/65' : 'text-stone'
          } ${isCenter ? 'mx-auto' : ''}`}
        >
          {description}
        </p>
      ) : null}
    </div>
  )
}
