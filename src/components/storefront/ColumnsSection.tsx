import type { StorefrontTheme } from '#/lib/api'
import { sectionPadding, headingFontFamily, typographyClass } from './theme-utils'

interface ColumnItem {
  heading?: string
  body?: string
}

interface ColumnsSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

/**
 * Multi-column info row (2-4 columns) for stacked content blocks that read
 * side-by-side on desktop and stack on mobile — e.g. "Location / Hours / Contact",
 * "Dine in / Pickup / Delivery", or feature lists.
 *
 * Each column is just a heading + body — no images. For image-heavy layouts use
 * image_grid; for stories about people use about/founder.
 */
export function ColumnsSection({ props, theme }: ColumnsSectionProps) {
  const heading = props.heading as string | undefined
  const subtitle = props.subtitle as string | undefined
  const items = (props.items as ColumnItem[] | undefined) ?? []
  const columnCount = Math.min(Math.max(Number(props.columns) || items.length || 3, 2), 4)
  const align = (props.align as 'left' | 'center') ?? 'center'

  if (items.length === 0) return null

  const colsClass =
    columnCount === 2
      ? 'sm:grid-cols-2'
      : columnCount === 4
        ? 'sm:grid-cols-2 lg:grid-cols-4'
        : 'sm:grid-cols-2 lg:grid-cols-3'

  const textColor = theme?.textColor ?? '#4A4A4A'
  const alignClass = align === 'left' ? 'text-left' : 'text-center'

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-6xl">
        {(heading || subtitle) && (
          <div className="mb-8 text-center">
            {heading && (
              <h2
                className={typographyClass('sectionHeading', theme)}
                style={{
                  color: theme?.primaryColor,
                  fontFamily: headingFontFamily(theme),
                }}
              >
                {heading}
              </h2>
            )}
            {subtitle && (
              <p
                className={`mt-2 ${typographyClass('subtitle', theme)}`}
                style={{ color: textColor }}
              >
                {subtitle}
              </p>
            )}
          </div>
        )}

        <div className={`grid grid-cols-1 gap-8 ${colsClass}`}>
          {items.map((item, i) => (
            <div key={i} className={alignClass}>
              {item.heading && (
                <h3
                  className={`mb-3 ${typographyClass('subtitle', theme)} font-semibold`}
                  style={{
                    color: theme?.primaryColor,
                    fontFamily: headingFontFamily(theme),
                  }}
                >
                  {item.heading}
                </h3>
              )}
              {item.body && (
                <p
                  className={`${typographyClass('body', theme)} whitespace-pre-line`}
                  style={{ color: textColor }}
                >
                  {item.body}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
