import type { StorefrontTheme } from '#/lib/api'
import {
  sectionPadding,
  borderRadiusClass,
  headingFontFamily,
  typographyClass,
  contrastText,
  primary,
} from './theme-utils'

interface CarouselSlide {
  image: string
  headline?: string
  body?: string
  ctaText?: string
  ctaUrl?: string
  /** Optional reference to a Coupon. v1: stored for tracking; slide content
   *  is baked at authoring time and does NOT live-fetch the coupon. */
  couponId?: string
}

interface CarouselSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

/**
 * Horizontal scroll-snap carousel for promos, ads, campaigns, multi-image
 * announcements. Slides can optionally link out via `ctaUrl` or carry a
 * `couponId` for analytics. CSS scroll-snap, no JS auto-advance — accessibility
 * and reduced-motion friendliness over marketing flash.
 */
export function CarouselSection({ props, theme }: CarouselSectionProps) {
  const heading = props.heading as string | undefined
  const subtitle = props.subtitle as string | undefined
  const slides = (props.slides as CarouselSlide[] | undefined) ?? []

  if (slides.length === 0) return null

  const radius = borderRadiusClass(theme)
  const headingFont = headingFontFamily(theme)
  const primaryColor = primary(theme)
  const onPrimary = contrastText(primaryColor)

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-6xl">
        {(heading || subtitle) && (
          <div className="mb-8 text-center">
            {heading && (
              <h2
                className={typographyClass('sectionHeading', theme)}
                style={{ color: theme?.primaryColor, fontFamily: headingFont }}
              >
                {heading}
              </h2>
            )}
            {subtitle && (
              <p
                className={`mt-2 ${typographyClass('subtitle', theme)}`}
                style={{ color: theme?.textColor ?? '#4A4A4A' }}
              >
                {subtitle}
              </p>
            )}
          </div>
        )}

        <div className="flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory">
          {slides.map((slide, i) => {
            const overlayText = contrastText('#000000')
            const card = (
              <div
                className={`relative min-w-[280px] flex-shrink-0 snap-start overflow-hidden sm:min-w-[360px] md:min-w-[440px] ${radius}`}
              >
                <img
                  src={slide.image}
                  alt={slide.headline ?? ''}
                  className="h-64 w-full object-cover md:h-80"
                />
                {(slide.headline || slide.body) && (
                  <div
                    className="absolute inset-x-0 bottom-0 p-4"
                    style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.7), rgba(0,0,0,0))' }}
                  >
                    {slide.headline && (
                      <h3
                        className={typographyClass('subheading', theme)}
                        style={{ color: overlayText, fontFamily: headingFont }}
                      >
                        {slide.headline}
                      </h3>
                    )}
                    {slide.body && (
                      <p
                        className={`mt-1 ${typographyClass('caption', theme)}`}
                        style={{ color: 'rgba(255,255,255,0.9)' }}
                      >
                        {slide.body}
                      </p>
                    )}
                    {slide.ctaText && (
                      <span
                        className={`mt-3 inline-block px-4 py-2 text-sm font-semibold ${radius}`}
                        style={{ backgroundColor: primaryColor, color: onPrimary }}
                      >
                        {slide.ctaText}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )

            const isExternal = slide.ctaUrl
              ? /^(https?:)?\/\//.test(slide.ctaUrl)
              : false
            return slide.ctaUrl ? (
              <a
                key={i}
                href={slide.ctaUrl}
                {...(isExternal
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
                className="block transition hover:opacity-95"
                data-coupon-id={slide.couponId}
              >
                {card}
              </a>
            ) : (
              <div key={i} data-coupon-id={slide.couponId}>
                {card}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
