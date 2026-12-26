import { useState } from 'react'
import { ImageOff } from 'lucide-react'

type DiscoveryImageProps = {
  src: string | null | undefined
  alt: string
  className?: string
  fallbackLabel?: string
}

/** Renders an API image URL with a graceful fallback for missing/broken images. */
export function DiscoveryImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'No image available',
}: DiscoveryImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = !src || failedSrc === src

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`grid place-items-center bg-gradient-to-br from-sand to-cream text-stone ${className}`}
      >
        <div className="flex flex-col items-center gap-2 px-4 text-center">
          <ImageOff className="size-7 text-moss/45" aria-hidden="true" />
          <span className="text-xs font-medium">{fallbackLabel}</span>
        </div>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  )
}
