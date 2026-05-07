import type { ReactNode } from 'react'
import type { StorefrontSection, StorefrontTheme, Restaurant, MenuCategory } from '#/lib/api'
import { HeroSection } from './HeroSection'
import { AboutSection } from './AboutSection'
import { FeaturedSection } from './FeaturedSection'
import { CtaSection } from './CtaSection'
import { GallerySection } from './GallerySection'
import { HoursSection } from './HoursSection'
import { FooterSection } from './FooterSection'
import { TestimonialsSection } from './TestimonialsSection'
import { FaqSection } from './FaqSection'
import { ReservationSection } from './ReservationSection'
import { SplitHeroSection } from './SplitHeroSection'
import { ImageGridSection } from './ImageGridSection'

interface SectionRendererProps {
  sections: StorefrontSection[]
  theme?: StorefrontTheme
  restaurant: Restaurant
  categories: MenuCategory[]
  menuContent: ReactNode
}

export function SectionRenderer({ sections, theme, restaurant, categories, menuContent }: SectionRendererProps) {
  return (
    <>
      {sections.map((section) => {
        const props = section.props
        switch (section.type) {
          case 'hero':
            return <HeroSection key={section.id} props={props} theme={theme} restaurant={restaurant} />
          case 'about':
            return <AboutSection key={section.id} props={props} theme={theme} />
          case 'featured':
            return <FeaturedSection key={section.id} props={props} theme={theme} categories={categories} />
          case 'menu':
            return <div key={section.id}>{menuContent}</div>
          case 'cta':
            return <CtaSection key={section.id} props={props} theme={theme} />
          case 'gallery':
            return <GallerySection key={section.id} props={props} theme={theme} />
          case 'hours':
            return <HoursSection key={section.id} props={props} theme={theme} restaurant={restaurant} />
          case 'footer':
            return <FooterSection key={section.id} props={props} theme={theme} restaurant={restaurant} />
          case 'testimonials':
            return <TestimonialsSection key={section.id} props={props} theme={theme} />
          case 'faq':
            return <FaqSection key={section.id} props={props} theme={theme} />
          case 'reservation':
            return <ReservationSection key={section.id} props={props} theme={theme} restaurant={restaurant} />
          case 'split_hero':
            return <SplitHeroSection key={section.id} props={props} theme={theme} restaurant={restaurant} />
          case 'image_grid':
            return <ImageGridSection key={section.id} props={props} theme={theme} />
          default:
            return null
        }
      })}
    </>
  )
}
