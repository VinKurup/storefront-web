import type { StorefrontTheme } from '#/lib/api'
import { sectionPadding, borderRadiusClass } from './theme-utils'

interface AboutSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

export function AboutSection({ props, theme }: AboutSectionProps) {
  const heading = (props.heading as string) || 'About Us'
  const text = props.text as string
  const image = props.image as string | undefined
  const layout = (props.layout as string) || 'centered'

  if (!text) return null

  const radius = borderRadiusClass(theme)

  if (layout === 'centered' || !image) {
    return (
      <section className={sectionPadding(theme)}>
        <div className="mx-auto max-w-3xl text-center">
          <h2
            className="mb-4 text-3xl font-bold"
            style={{
              color: theme?.primaryColor,
              fontFamily: theme?.headingFont ? `"${theme.headingFont}", serif` : undefined,
            }}
          >
            {heading}
          </h2>
          <p
            className="text-lg leading-relaxed"
            style={{ color: theme?.textColor ?? '#4A4A4A' }}
          >
            {text}
          </p>
        </div>
      </section>
    )
  }

  const isTextLeft = layout === 'text-left'

  return (
    <section className={sectionPadding(theme)}>
      <div className={`mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-center ${isTextLeft ? '' : 'md:flex-row-reverse'}`}>
        <div className="flex-1">
          <h2
            className="mb-4 text-3xl font-bold"
            style={{
              color: theme?.primaryColor,
              fontFamily: theme?.headingFont ? `"${theme.headingFont}", serif` : undefined,
            }}
          >
            {heading}
          </h2>
          <p
            className="text-lg leading-relaxed"
            style={{ color: theme?.textColor ?? '#4A4A4A' }}
          >
            {text}
          </p>
        </div>
        <div className="flex-1">
          <img
            src={image}
            alt={heading}
            className={`h-64 w-full object-cover md:h-80 ${radius}`}
          />
        </div>
      </div>
    </section>
  )
}
