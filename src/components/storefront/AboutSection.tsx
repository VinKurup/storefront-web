import type { StorefrontTheme } from '#/lib/api'
import {
  sectionPadding,
  borderRadiusClass,
  headingFontFamily,
  typographyClass,
} from './theme-utils'

interface AboutSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
}

export function AboutSection({ props, theme }: AboutSectionProps) {
  const heading = (props.heading as string) || 'About Us'
  const subheading = props.subheading as string | undefined
  const text = props.text as string
  const image = props.image as string | undefined
  const layout = (props.layout as string) || 'centered'

  if (!text) return null

  const radius = borderRadiusClass(theme)
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const textColor = theme?.textColor ?? '#4A4A4A'
  const headingFont = headingFontFamily(theme)
  const bodyClass = typographyClass('body', theme)
  const sectionHeadingClass = typographyClass('sectionHeading', theme)
  const displayClass = typographyClass('display', theme)
  const subheadingClass = typographyClass('subheading', theme)

  const renderParagraphs = () =>
    paragraphs.map((para, i) => (
      <p
        key={i}
        className={`${bodyClass} whitespace-pre-line ${i > 0 ? 'mt-4' : ''}`}
        style={{ color: textColor }}
      >
        {para}
      </p>
    ))

  if (layout === 'editorial') {
    return (
      <section className={sectionPadding(theme)}>
        <div className="mx-auto max-w-4xl">
          <h2
            className={`text-center ${displayClass}`}
            style={{ color: theme?.primaryColor, fontFamily: headingFont }}
          >
            {heading}
          </h2>
          {subheading && (
            <p
              className={`mt-8 text-center ${subheadingClass}`}
              style={{ color: theme?.textColor ?? '#1A1A1A', fontFamily: headingFont }}
            >
              {subheading}
            </p>
          )}
          {image && (
            <img
              src={image}
              alt={heading}
              loading="lazy"
              decoding="async"
              className={`mx-auto mt-10 h-64 w-full max-w-3xl object-cover md:h-96 ${radius}`}
            />
          )}
          <div className="mx-auto mt-10 max-w-2xl">{renderParagraphs()}</div>
        </div>
      </section>
    )
  }

  if (layout === 'founder') {
    return (
      <section className={sectionPadding(theme)}>
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-10 md:flex-row md:items-start">
          {image && (
            <div className="flex-shrink-0">
              <img
                src={image}
                alt={heading}
                loading="lazy"
                decoding="async"
                className={`h-48 w-48 object-cover md:h-64 md:w-64 ${theme?.borderRadius === 'full' ? 'rounded-full' : radius}`}
              />
            </div>
          )}
          <div className="flex-1 text-center md:text-left">
            <h2
              className={sectionHeadingClass}
              style={{ color: theme?.primaryColor, fontFamily: headingFont }}
            >
              {heading}
            </h2>
            {subheading && (
              <p
                className="mt-2 text-lg italic"
                style={{ color: textColor }}
              >
                {subheading}
              </p>
            )}
            <div className="mt-6">{renderParagraphs()}</div>
          </div>
        </div>
      </section>
    )
  }

  if (layout === 'centered' || !image) {
    return (
      <section className={sectionPadding(theme)}>
        <div className="mx-auto max-w-3xl text-center">
          <h2
            className={`mb-4 ${sectionHeadingClass}`}
            style={{ color: theme?.primaryColor, fontFamily: headingFont }}
          >
            {heading}
          </h2>
          {subheading && (
            <p
              className={`mb-6 ${subheadingClass}`}
              style={{ color: theme?.textColor ?? '#1A1A1A', fontFamily: headingFont }}
            >
              {subheading}
            </p>
          )}
          {renderParagraphs()}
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
            className={`mb-4 ${sectionHeadingClass}`}
            style={{ color: theme?.primaryColor, fontFamily: headingFont }}
          >
            {heading}
          </h2>
          {subheading && (
            <p
              className={`mb-6 ${subheadingClass}`}
              style={{ color: theme?.textColor ?? '#1A1A1A', fontFamily: headingFont }}
            >
              {subheading}
            </p>
          )}
          {renderParagraphs()}
        </div>
        <div className="flex-1">
          <img
            src={image}
            alt={heading}
            loading="lazy"
            decoding="async"
            className={`h-64 w-full object-cover md:h-80 ${radius}`}
          />
        </div>
      </div>
    </section>
  )
}
