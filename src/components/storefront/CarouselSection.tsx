import type { ReactNode } from 'react'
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

type CarouselLayout = 'auto' | 'feature' | 'carousel' | 'masonry' | 'grid'
type ResolvedLayout = Exclude<CarouselLayout, 'auto'>

interface CarouselSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

/**
 * Marketing tiles for promos, menu callouts, loyalty, events. Layout adapts
 * to slide count via `props.layout` — default `"auto"` picks feature for one
 * tile, grid for 2–3, horizontal carousel for 4+. Operators can override
 * with `"feature"`, `"grid"`, `"masonry"`, or `"carousel"`.
 */
export function CarouselSection({ props, theme }: CarouselSectionProps) {
  const heading = props.heading as string | undefined
  const subtitle = props.subtitle as string | undefined
  const slides = (props.slides as CarouselSlide[] | undefined) ?? []
  const declared = (props.layout as CarouselLayout | undefined) ?? 'auto'

  if (slides.length === 0) return null

  const layout: ResolvedLayout = declared === 'auto' ? pickAutoLayout(slides.length) : declared

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-6xl">
        <SectionHeader heading={heading} subtitle={subtitle} theme={theme} />
        {layout === 'feature' && <FeatureLayout slides={slides} theme={theme} />}
        {layout === 'grid' && <GridLayout slides={slides} theme={theme} />}
        {layout === 'masonry' && <MasonryLayout slides={slides} theme={theme} />}
        {layout === 'carousel' && <CarouselLayout slides={slides} theme={theme} />}
      </div>
    </section>
  )
}

function pickAutoLayout(count: number): ResolvedLayout {
  if (count === 1) return 'feature'
  if (count <= 3) return 'grid'
  return 'carousel'
}

function SectionHeader({
  heading,
  subtitle,
  theme,
}: {
  heading?: string
  subtitle?: string
  theme?: StorefrontTheme
}) {
  if (!heading && !subtitle) return null
  const headingFont = headingFontFamily(theme)
  return (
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
  )
}

// === Layouts ===

function FeatureLayout({ slides, theme }: { slides: CarouselSlide[]; theme?: StorefrontTheme }) {
  return (
    <div className="space-y-6">
      {slides.map((slide, i) => (
        <SlideLink key={i} slide={slide}>
          <FeatureCard slide={slide} theme={theme} />
        </SlideLink>
      ))}
    </div>
  )
}

function GridLayout({ slides, theme }: { slides: CarouselSlide[]; theme?: StorefrontTheme }) {
  // 2 slides → 2 cols on tablet+. 3+ → up to 3 cols, rows wrap for 4+.
  const colsClass = slides.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
  return (
    <div className={`grid grid-cols-1 gap-5 ${colsClass}`}>
      {slides.map((slide, i) => (
        <SlideLink key={i} slide={slide}>
          <TileCard slide={slide} theme={theme} sizing="aspect-[4/3]" />
        </SlideLink>
      ))}
    </div>
  )
}

function MasonryLayout({ slides, theme }: { slides: CarouselSlide[]; theme?: StorefrontTheme }) {
  // CSS columns pack cards with their natural image aspect ratios.
  return (
    <div className="columns-1 gap-5 sm:columns-2 lg:columns-3">
      {slides.map((slide, i) => (
        <div key={i} className="mb-5 break-inside-avoid">
          <SlideLink slide={slide}>
            <TileCard slide={slide} theme={theme} sizing="" />
          </SlideLink>
        </div>
      ))}
    </div>
  )
}

function CarouselLayout({ slides, theme }: { slides: CarouselSlide[]; theme?: StorefrontTheme }) {
  return (
    <div className="flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory">
      {slides.map((slide, i) => (
        <div
          key={i}
          className="min-w-[280px] flex-shrink-0 snap-start sm:min-w-[360px] md:min-w-[440px]"
        >
          <SlideLink slide={slide}>
            <TileCard slide={slide} theme={theme} sizing="h-64 md:h-80" />
          </SlideLink>
        </div>
      ))}
    </div>
  )
}

// === Cards ===

function FeatureCard({ slide, theme }: { slide: CarouselSlide; theme?: StorefrontTheme }) {
  const radius = borderRadiusClass(theme)
  const headingFont = headingFontFamily(theme)
  const primaryColor = primary(theme)
  const onPrimary = contrastText(primaryColor)
  const overlayText = contrastText('#000000')
  const hasOverlay = slide.headline || slide.body || slide.ctaText
  return (
    <div className={`relative overflow-hidden ${radius}`}>
      <img
        src={slide.image}
        alt={slide.headline ?? ''}
        className="h-72 w-full object-cover md:h-[28rem]"
      />
      {hasOverlay && (
        <div
          className="absolute inset-x-0 bottom-0 p-6 md:p-10"
          style={{
            background:
              'linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.2) 60%, rgba(0,0,0,0))',
          }}
        >
          <div className="mx-auto max-w-3xl">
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
                className={`mt-2 ${typographyClass('body', theme)}`}
                style={{ color: 'rgba(255,255,255,0.95)' }}
              >
                {slide.body}
              </p>
            )}
            {slide.ctaText && (
              <span
                className={`mt-4 inline-block px-5 py-2.5 text-sm font-semibold ${radius}`}
                style={{ backgroundColor: primaryColor, color: onPrimary }}
              >
                {slide.ctaText}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function TileCard({
  slide,
  theme,
  sizing,
}: {
  slide: CarouselSlide
  theme?: StorefrontTheme
  /** Tailwind sizing applied to the image. Empty string = natural height (masonry). */
  sizing: string
}) {
  const radius = borderRadiusClass(theme)
  const headingFont = headingFontFamily(theme)
  const primaryColor = primary(theme)
  const onPrimary = contrastText(primaryColor)
  const overlayText = contrastText('#000000')
  const hasOverlay = slide.headline || slide.body || slide.ctaText
  return (
    <div className={`relative w-full overflow-hidden ${radius}`}>
      <img
        src={slide.image}
        alt={slide.headline ?? ''}
        className={`block w-full object-cover ${sizing}`.trim()}
      />
      {hasOverlay && (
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
}

function SlideLink({ slide, children }: { slide: CarouselSlide; children: ReactNode }) {
  if (!slide.ctaUrl) {
    return <div data-coupon-id={slide.couponId}>{children}</div>
  }
  const isExternal = /^(https?:)?\/\//.test(slide.ctaUrl)
  return (
    <a
      href={slide.ctaUrl}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="block transition hover:opacity-95"
      data-coupon-id={slide.couponId}
    >
      {children}
    </a>
  )
}
