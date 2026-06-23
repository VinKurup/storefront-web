import { useQuery } from '@tanstack/react-query'
import type { StorefrontTheme } from '#/lib/api'
import { fetchReviewsForHost, type PublicReview } from '#/lib/reviews-api'
import { sectionPadding, borderRadiusClass, accent, headingFontFamily, typographyClass } from './theme-utils'

interface ReviewsSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

/** Filled stars up to `rating`, muted remainder, out of 5. */
function StarRow({ rating, color }: { rating: number; color: string }) {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)))
  return (
    <div className="flex" aria-label={`${clamped} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} style={{ color: n <= clamped ? color : '#D4D4D8' }}>
          ★
        </span>
      ))}
    </div>
  )
}

export function ReviewsSection({ props, theme }: ReviewsSectionProps) {
  const heading = (props.heading as string) || 'What our customers say'
  const count = Math.min(10, (props.count as number) || 6)
  const host = typeof window !== 'undefined' ? window.location.host : ''

  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews', 'showcase', host, count],
    queryFn: () => fetchReviewsForHost(host, count),
    staleTime: 5 * 60 * 1000,
  })

  if (reviews.length === 0) return null

  const radius = borderRadiusClass(theme)

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 text-center">
          <h2
            className={typographyClass('sectionHeading', theme)}
            style={{
              color: theme?.primaryColor,
              fontFamily: headingFontFamily(theme),
            }}
          >
            {heading}
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {reviews.map((review: PublicReview) => (
            <figure
              key={review.id}
              className={`flex flex-col border border-[var(--color-border)] bg-white p-6 ${radius}`}
            >
              <StarRow rating={review.rating} color={accent(theme)} />
              <blockquote
                className={`mt-3 flex-1 ${typographyClass('body', theme)}`}
                style={{ color: theme?.textColor ?? '#1A1A1A' }}
              >
                {review.text}
              </blockquote>
              <figcaption className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
                <span
                  className={`font-semibold ${typographyClass('caption', theme)}`}
                  style={{ color: theme?.primaryColor }}
                >
                  {review.authorFirstName}
                </span>
                <span className={typographyClass('caption', theme)} style={{ color: theme?.textColor ?? '#71717A' }}>
                  Verified order
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
