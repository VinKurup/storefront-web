import type { StorefrontTheme } from '#/lib/api';
import { sectionPadding, borderRadiusClass, accent, headingFontFamily, typographyClass } from './theme-utils';

interface Testimonial {
  quote: string;
  name?: string;
  /** e.g. "Whyte Ave regular", "Edmonton" */
  context?: string;
  imageUrl?: string;
}

interface TestimonialsSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
}

export function TestimonialsSection({ props, theme }: TestimonialsSectionProps) {
  const heading = (props.heading as string) || 'What our regulars say';
  const subtitle = props.subtitle as string | undefined;
  const items = (props.items as Testimonial[] | undefined) ?? [];

  if (items.length === 0) return null;

  const radius = borderRadiusClass(theme);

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
          {subtitle && (
            <p className={`mt-2 ${typographyClass('subtitle', theme)}`} style={{ color: theme?.textColor ?? '#4A4A4A' }}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((t, i) => (
            <figure
              key={i}
              className={`flex flex-col border border-[var(--color-border)] bg-white p-6 ${radius}`}
            >
              <blockquote
                className={`flex-1 ${typographyClass('body', theme)}`}
                style={{ color: theme?.textColor ?? '#1A1A1A' }}
              >
                <span style={{ color: accent(theme) }}>“</span>
                {t.quote}
                <span style={{ color: accent(theme) }}>”</span>
              </blockquote>
              {(t.name || t.context || t.imageUrl) && (
                <figcaption className="mt-4 flex items-center gap-3 border-t border-[var(--color-border)] pt-4">
                  {t.imageUrl && (
                    <img
                      src={t.imageUrl}
                      alt={t.name ?? ''}
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  )}
                  <div className={typographyClass('caption', theme)}>
                    {t.name && (
                      <div className="font-semibold" style={{ color: theme?.primaryColor }}>
                        {t.name}
                      </div>
                    )}
                    {t.context && (
                      <div style={{ color: theme?.textColor ?? '#71717A' }}>{t.context}</div>
                    )}
                  </div>
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
