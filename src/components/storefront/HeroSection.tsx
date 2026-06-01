import type { StorefrontTheme, Restaurant } from '#/lib/api'
import { primary, headingFontFamily, typographyClass } from './theme-utils'

interface HeroSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
  restaurant: Restaurant
}

export function HeroSection({ props, theme, restaurant }: HeroSectionProps) {
  const headline = (props.headline as string) || restaurant.name
  const subtitle = (props.subtitle as string) || `${restaurant.address}, ${restaurant.city}`
  const backgroundImage = props.backgroundImage as string | undefined
  const overlayColor = (props.overlayColor as string) || 'rgba(0,0,0,0.5)'
  const layout = (props.layout as string) || 'centered'

  const logoUrl = (restaurant.organization?.assets as Record<string, unknown> | undefined)?.logoUrl as string | undefined
  const logos = (restaurant.organization?.assets as Record<string, unknown> | undefined)?.logos as Record<string, string> | undefined
  const logo = logoUrl || (logos ? Object.values(logos)[0] : undefined)

  const textAlign = layout === 'left' ? 'items-start text-left' : 'items-center text-center'

  return (
    <section className="relative flex min-h-[320px] items-center overflow-hidden sm:min-h-[400px] lg:min-h-[480px]">
      {/* Background */}
      {backgroundImage ? (
        <>
          <img
            src={backgroundImage}
            alt=""
            // LCP element: load eagerly with high priority so it isn't queued
            // behind below-the-fold assets. (No loading="lazy" here on purpose.)
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{ backgroundColor: overlayColor }}
          />
        </>
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, ${primary(theme)} 0%, ${theme?.secondaryColor || adjustColor(primary(theme), -30)} 100%)`,
          }}
        />
      )}

      {/* Content */}
      <div className={`relative z-10 mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-16 ${textAlign}`}>
        {logo && (
          <img
            src={logo}
            alt={headline}
            className="mb-2 h-16 w-16 rounded-full object-cover ring-2 ring-white/30 sm:h-20 sm:w-20"
            style={layout === 'centered' ? { marginLeft: 'auto', marginRight: 'auto' } : undefined}
          />
        )}
        <h1
          className={`${typographyClass('display', theme)} text-white`}
          style={{ fontFamily: headingFontFamily(theme) }}
        >
          {headline}
        </h1>
        <p className={`${typographyClass('subtitle', theme)} text-white/80`}>{subtitle}</p>
      </div>
    </section>
  )
}

/** Darken/lighten a hex color by the given amount */
function adjustColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16)
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xFF) + amount))
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xFF) + amount))
  const b = Math.min(255, Math.max(0, (num & 0xFF) + amount))
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}
