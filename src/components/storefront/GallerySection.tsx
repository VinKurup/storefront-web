import type { StorefrontTheme } from '#/lib/api'
import { sectionPadding, borderRadiusClass } from './theme-utils'

interface GalleryImage {
  url: string
  alt?: string
  width?: number
  height?: number
}

type GalleryLayout = 'uniform' | 'natural' | 'masonry'

interface GallerySectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

export function GallerySection({ props, theme }: GallerySectionProps) {
  const images = (props.images as GalleryImage[]) || []
  const columns = (props.columns as number) || 3
  const rawLayout = props.layout as GalleryLayout | undefined

  if (images.length === 0) return null

  // Default to 'natural' when any image carries intrinsic dimensions; fall back
  // to legacy fixed-height 'uniform' otherwise so older storefronts don't shift.
  const hasDims = images.some((img) => isFiniteDim(img.width) && isFiniteDim(img.height))
  const layout: GalleryLayout = rawLayout ?? (hasDims ? 'natural' : 'uniform')

  const radius = borderRadiusClass(theme)

  if (layout === 'masonry') {
    const colsClass =
      columns === 2
        ? 'columns-2'
        : columns === 4
          ? 'columns-2 sm:columns-3 lg:columns-4'
          : 'columns-2 sm:columns-3'
    return (
      <section className={sectionPadding(theme)}>
        <div className="mx-auto max-w-6xl">
          <div className={`${colsClass} gap-3 [&>img]:mb-3`}>
            {images.map((img, i) => (
              <img
                key={i}
                src={img.url}
                alt={img.alt || ''}
                loading="lazy"
                decoding="async"
                className={`block w-full break-inside-avoid ${radius}`}
              />
            ))}
          </div>
        </div>
      </section>
    )
  }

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
          {images.map((img, i) => {
            if (layout === 'natural' && isFiniteDim(img.width) && isFiniteDim(img.height)) {
              return (
                <img
                  key={i}
                  src={img.url}
                  alt={img.alt || ''}
                  width={img.width}
                  height={img.height}
                  loading="lazy"
                  decoding="async"
                  className={`w-full object-cover ${radius}`}
                  style={{ aspectRatio: `${img.width} / ${img.height}` }}
                />
              )
            }
            return (
              <img
                key={i}
                src={img.url}
                alt={img.alt || ''}
                loading="lazy"
                decoding="async"
                className={`h-48 w-full object-cover sm:h-56 ${radius}`}
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}

function isFiniteDim(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}
