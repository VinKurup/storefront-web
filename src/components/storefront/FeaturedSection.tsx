import type { StorefrontTheme, MenuCategory } from '#/lib/api'
import { formatPrice } from '#/lib/api'
import { sectionPadding, borderRadiusClass, accent, headingFontFamily, typographyClass } from './theme-utils'

interface FeaturedSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
  categories: MenuCategory[]
}

export function FeaturedSection({ props, theme, categories }: FeaturedSectionProps) {
  const heading = (props.heading as string) || 'Featured'
  const subtitle = props.subtitle as string | undefined
  const itemIds = (props.itemIds as string[]) || []
  const layout = (props.layout as string) || 'grid'

  // Resolve items from categories
  const allItems = categories.flatMap((c) => c.items.map((ci) => ci.item))
  const featured = itemIds
    .map((id) => allItems.find((item) => item.id === id))
    .filter(Boolean)

  if (featured.length === 0) return null

  const radius = borderRadiusClass(theme)

  return (
    <section className={sectionPadding(theme)}>
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 text-center">
          <h2
            className={typographyClass('sectionHeading', theme)}
            style={{
              color: theme?.primaryColor,
              fontFamily: headingFontFamily(theme),
            }}
          >
            {heading}
          </h2>
          {subtitle && (
            <p className={`mt-2 ${typographyClass('subtitle', theme)}`} style={{ color: theme?.textColor ?? '#4A4A4A' }}>
              {subtitle}
            </p>
          )}
        </div>

        <div
          className={
            layout === 'carousel'
              ? 'flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory'
              : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
          }
        >
          {featured.map((item) => {
            if (!item) return null
            return (
              <div
                key={item.id}
                className={`overflow-hidden border border-[var(--color-border)] bg-white transition hover:shadow-md ${radius} ${layout === 'carousel' ? 'min-w-[280px] snap-start' : ''}`}
              >
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="h-48 w-full object-cover"
                  />
                )}
                <div className="p-4">
                  <h3
                    className="text-lg font-semibold"
                    style={{ color: theme?.primaryColor }}
                  >
                    {item.name}
                  </h3>
                  {item.description && (
                    <p className={`mt-1 line-clamp-2 ${typographyClass('caption', theme)}`} style={{ color: theme?.textColor ?? '#4A4A4A' }}>
                      {item.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-lg font-bold" style={{ color: accent(theme) }}>
                      {formatPrice(item.priceInCents)}
                    </span>
                    {item.tags.length > 0 && (
                      <div className="flex gap-1">
                        {item.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full px-2 py-0.5 text-xs"
                            style={{
                              backgroundColor: `${accent(theme)}15`,
                              color: accent(theme),
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
