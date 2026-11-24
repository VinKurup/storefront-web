import type { StorefrontSection, StorefrontTheme, Restaurant, MenuCategory, IsOpenResult } from '#/lib/api'
import { HeroSection } from './HeroSection'
import { AboutSection } from './AboutSection'
import { FeaturedSection } from './FeaturedSection'
import { CtaSection } from './CtaSection'
import { GallerySection } from './GallerySection'
import { HoursSection } from './HoursSection'
import { FooterSection } from './FooterSection'
import { TestimonialsSection } from './TestimonialsSection'
import { ReviewsSection } from './ReviewsSection'
import { FaqSection } from './FaqSection'
import { ReservationSection } from './ReservationSection'
import { SplitHeroSection } from './SplitHeroSection'
import { ImageGridSection } from './ImageGridSection'
import { FullBleedBannerSection } from './FullBleedBannerSection'
import { CarouselSection } from './CarouselSection'
import { ColumnsSection } from './ColumnsSection'
import { MenuDisplay, type MenuCategoryNav } from './MenuDisplay'

interface SectionRendererProps {
  sections: StorefrontSection[]
  theme?: StorefrontTheme
  restaurant: Restaurant
  categories: MenuCategory[]
  /** Invoked when a menu section's "Order Online" CTA is tapped. */
  onOrderClick: () => void
  /** Invoked when a reservation section's native CTA is tapped — opens the ReservationDrawer. */
  onReserveClick?: () => void
  /** Current open/closed status — sections gate their order CTAs when closed. */
  isOpenStatus?: IsOpenResult
}

export function SectionRenderer({ sections, theme, restaurant, categories, onOrderClick, onReserveClick, isOpenStatus }: SectionRendererProps) {
  return (
    <>
      {sections.map((section) => {
        const props = section.props
        // Each section gets an outer element with its id so the sticky header's
        // anchor nav can scroll to it. scroll-mt-20 reserves space so the
        // anchor target isn't hidden behind the sticky header.
        const inner = (() => {
          switch (section.type) {
            case 'hero':
              return <HeroSection props={props} theme={theme} restaurant={restaurant} />
            case 'about':
              return <AboutSection props={props} theme={theme} />
            case 'featured':
              return <FeaturedSection props={props} theme={theme} categories={categories} />
            case 'menu':
              return (
                <MenuDisplay
                  restaurant={restaurant}
                  categories={categories}
                  theme={theme}
                  sectionProps={{
                    categoryNav: props.categoryNav as MenuCategoryNav | undefined,
                    heading: props.heading as string | undefined,
                    subheading: props.subheading as string | undefined,
                    categoryFilter: Array.isArray(props.categoryFilter)
                      ? (props.categoryFilter as string[])
                      : undefined,
                    ctaLabel: props.ctaLabel as string | undefined,
                  }}
                  onOrderClick={onOrderClick}
                  isOpenStatus={isOpenStatus}
                />
              )
            case 'cta':
              return <CtaSection props={props} theme={theme} isOpenStatus={isOpenStatus} timezone={restaurant.timezone} onOrderClick={onOrderClick} />
            case 'gallery':
              return <GallerySection props={props} theme={theme} />
            case 'hours':
              return <HoursSection props={props} theme={theme} restaurant={restaurant} />
            case 'footer':
              // Legacy: footer used to be a section type. New flow puts it at
              // Storefront.footer (top-level). Existing pilot storefronts may
              // still emit this; render and warn.
              if (typeof console !== 'undefined') {
                console.warn('Storefront has a legacy footer section — migrate to Storefront.footer (top-level)')
              }
              return <FooterSection props={props} theme={theme} restaurant={restaurant} />
            case 'testimonials':
              return <TestimonialsSection props={props} theme={theme} />
            case 'reviews':
              return <ReviewsSection props={props} theme={theme} />
            case 'faq':
              return <FaqSection props={props} theme={theme} />
            case 'reservation':
              return <ReservationSection props={props} theme={theme} restaurant={restaurant} onReserveClick={onReserveClick} />
            case 'split_hero':
              return <SplitHeroSection props={props} theme={theme} restaurant={restaurant} />
            case 'full_bleed_banner':
              return <FullBleedBannerSection props={props} theme={theme} />
            case 'image_grid':
              return <ImageGridSection props={props} theme={theme} />
            case 'carousel':
              return <CarouselSection props={props} theme={theme} />
            case 'columns':
              return <ColumnsSection props={props} theme={theme} />
            default:
              return null
          }
        })()
        if (inner == null) return null
        return (
          <div key={section.id} id={section.id} className="scroll-mt-20">
            {inner}
          </div>
        )
      })}
    </>
  )
}
