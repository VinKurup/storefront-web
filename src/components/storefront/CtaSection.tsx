import type { StorefrontTheme } from '#/lib/api'
import { borderRadiusClass, primary } from './theme-utils'

interface CtaSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

export function CtaSection({ props, theme }: CtaSectionProps) {
  const heading = (props.heading as string) || 'Ready to order?'
  const text = props.text as string | undefined
  const buttonText = (props.buttonText as string) || 'Order Now'
  const backgroundColor = (props.backgroundColor as string) || primary(theme)

  const radius = borderRadiusClass(theme)

  const handleClick = () => {
    // Scroll to the menu section
    const menuEl = document.querySelector('[data-section="menu"]')
    if (menuEl) {
      menuEl.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <section
      className="px-4 py-16 text-center"
      style={{ backgroundColor }}
    >
      <div className="mx-auto max-w-2xl">
        <h2
          className="text-3xl font-bold text-white"
          style={{ fontFamily: theme?.headingFont ? `"${theme.headingFont}", serif` : undefined }}
        >
          {heading}
        </h2>
        {text && <p className="mt-3 text-lg text-white/80">{text}</p>}
        <button
          onClick={handleClick}
          className={`mt-6 bg-white px-8 py-3 text-lg font-semibold transition hover:opacity-90 ${radius}`}
          style={{ color: backgroundColor }}
        >
          {buttonText}
        </button>
      </div>
    </section>
  )
}
