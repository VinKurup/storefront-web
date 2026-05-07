import type { StorefrontTheme } from '#/lib/api'
import { sectionPadding, borderRadiusClass } from './theme-utils'

interface GalleryImage {
  url: string
  alt?: string
}

interface GallerySectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

export function GallerySection({ props, theme }: GallerySectionProps) {
  const images = (props.images as GalleryImage[]) || []
  const columns = (props.columns as number) || 3

  if (images.length === 0) return null

  const radius = borderRadiusClass(theme)
  const colClass =
    columns === 2
      ? 'grid-cols-2'
      : columns === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3'

  return (
    <section className={sectionPadding(theme)}>
      <div className="mx-auto max-w-6xl">
        <div className={`grid gap-3 ${colClass}`}>
          {images.map((img, i) => (
            <img
              key={i}
              src={img.url}
              alt={img.alt || ''}
              className={`h-48 w-full object-cover sm:h-56 ${radius}`}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
