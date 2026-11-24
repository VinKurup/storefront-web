import type { IsOpenResult, StorefrontTheme } from '#/lib/api'
import { borderRadiusClass, primary, headingFontFamily, typographyClass, contrastText } from './theme-utils'
import { formatReopens } from './formatReopens'

interface CtaSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
  isOpenStatus?: IsOpenResult
  /** Restaurant's IANA timezone, for the "reopens X" label. */
  timezone: string
  /** Optional: when supplied, the CTA opens the order drawer instead of scrolling to the menu. */
  onOrderClick?: () => void
}

export function CtaSection({ props, theme, isOpenStatus, timezone, onOrderClick }: CtaSectionProps) {
  const heading = (props.heading as string) || 'Ready to order?'
  const text = props.text as string | undefined
  const buttonText = (props.buttonText as string) || 'Order Now'
  const backgroundColor = (props.backgroundColor as string) || primary(theme)
  const onBg = contrastText(backgroundColor)
  const onBgMuted = onBg === '#FFFFFF' ? 'rgba(255,255,255,0.8)' : 'rgba(26,26,26,0.75)'

  const radius = borderRadiusClass(theme)
  const isClosed = isOpenStatus ? !isOpenStatus.isOpen : false

  const handleClick = () => {
    if (isClosed) return
    if (onOrderClick) {
      onOrderClick()
      return
    }
    const menuEl = document.querySelector('[data-section="menu"]')
    if (menuEl) menuEl.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <section
      className="px-4 py-16 text-center"
      style={{ backgroundColor }}
    >
      <div className="mx-auto max-w-2xl">
        <h2
          className={typographyClass('sectionHeading', theme)}
          style={{ color: onBg, fontFamily: headingFontFamily(theme) }}
        >
          {heading}
        </h2>
        {text && (
          <p
            className={`mt-3 ${typographyClass('subtitle', theme)}`}
            style={{ color: onBgMuted }}
          >
            {text}
          </p>
        )}
        {isClosed ? (
          <div
            className={`mt-6 inline-block px-6 py-3 text-base font-semibold ${radius}`}
            style={{ backgroundColor: onBgMuted, color: backgroundColor }}
            aria-disabled="true"
          >
            {closedLabel(isOpenStatus, timezone)}
          </div>
        ) : (
          <button
            onClick={handleClick}
            className={`mt-6 px-8 py-3 text-lg font-semibold transition hover:opacity-90 ${radius}`}
            style={{ backgroundColor: onBg, color: backgroundColor }}
          >
            {buttonText}
          </button>
        )}
      </div>
    </section>
  )
}

function closedLabel(status: IsOpenResult | undefined, timezone: string): string {
  if (!status) return 'Closed'
  const reopens = formatReopens(status.opensAt, timezone)
  if (status.reason) return `Closed — ${status.reason}${reopens ? ` · reopens ${reopens}` : ''}`
  return reopens ? `Closed — reopens ${reopens}` : 'Closed right now'
}
