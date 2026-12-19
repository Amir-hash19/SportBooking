import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from 'react'

type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'outline'
  | 'outline-light'
  | 'ghost'

type ButtonSize = 'sm' | 'md' | 'lg'

type ButtonStyleProps = {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  children: ReactNode
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-cream hover:bg-forest',
  accent: 'bg-lime text-ink hover:bg-lime-soft',
  outline:
    'border border-ink/15 bg-transparent text-ink hover:border-ink/30 hover:bg-ink/[0.04]',
  'outline-light':
    'border border-cream/20 bg-transparent text-cream hover:border-cream/40 hover:bg-cream/10',
  ghost: 'bg-transparent text-ink hover:bg-ink/5',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-10 px-4 text-sm',
  md: 'h-12 px-5 text-sm',
  lg: 'h-14 px-6 text-base',
}

function buttonStyles({
  variant = 'primary',
  size = 'md',
  className = '',
}: Omit<ButtonStyleProps, 'children'>) {
  return [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 active:scale-[0.98]',
    variantStyles[variant],
    sizeStyles[size],
    className,
  ]
    .filter(Boolean)
    .join(' ')
}

type ButtonProps = ButtonStyleProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ButtonStyleProps>

export function Button({
  variant,
  size,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button className={buttonStyles({ variant, size, className })} {...props}>
      {children}
    </button>
  )
}

type ButtonLinkProps = ButtonStyleProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof ButtonStyleProps> & {
    href: string
  }

export function ButtonLink({
  variant,
  size,
  className,
  children,
  href,
  ...props
}: ButtonLinkProps) {
  return (
    <a href={href} className={buttonStyles({ variant, size, className })} {...props}>
      {children}
    </a>
  )
}
