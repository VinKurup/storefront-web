import type { StorefrontTheme, Restaurant } from '#/lib/api'
import { sectionPadding, headingFontFamily, typographyClass } from './theme-utils'

interface HoursSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
  restaurant: Restaurant
}

export function HoursSection({ props, theme, restaurant }: HoursSectionProps) {
  const heading = (props.heading as string) || 'Hours & Location'

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-3xl text-center">
        <h2
          className={`mb-6 ${typographyClass('sectionHeading', theme)}`}
          style={{
            color: theme?.primaryColor,
            fontFamily: headingFontFamily(theme),
          }}
        >
          {heading}
        </h2>

        <div className="space-y-2" style={{ color: theme?.textColor ?? '#4A4A4A' }}>
          <p className={`${typographyClass('subtitle', theme)} font-medium`} style={{ color: theme?.primaryColor }}>
            {restaurant.name}
          </p>
          <p>{restaurant.address}{restaurant.address2 ? `, ${restaurant.address2}` : ''}</p>
          <p>{restaurant.city}, {restaurant.province} {restaurant.postalCode}</p>
          {restaurant.phone && <p className="mt-2">{restaurant.phone}</p>}
          {restaurant.email && <p>{restaurant.email}</p>}
        </div>
      </div>
    </section>
  )
}
