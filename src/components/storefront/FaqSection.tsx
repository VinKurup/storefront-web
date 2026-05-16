import type { StorefrontTheme } from '#/lib/api';
import { sectionPadding, borderRadiusClass, headingFontFamily, typographyClass } from './theme-utils';

interface FaqItem {
  question: string;
  answer: string;
}

interface FaqSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
}

/**
 * Native <details>/<summary> accordion — accessible, keyboard-friendly, no JS.
 */
export function FaqSection({ props, theme }: FaqSectionProps) {
  const heading = (props.heading as string) || 'Frequently asked';
  const items = (props.items as FaqItem[] | undefined) ?? [];

  if (items.length === 0) return null;

  const radius = borderRadiusClass(theme);

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-3xl">
        <h2
          className={`mb-8 text-center ${typographyClass('sectionHeading', theme)}`}
          style={{
            color: theme?.primaryColor,
            fontFamily: headingFontFamily(theme),
          }}
        >
          {heading}
        </h2>

        <div className="space-y-3">
          {items.map((item, i) => (
            <details
              key={i}
              className={`group border border-[var(--color-border)] bg-white p-5 transition open:shadow-sm ${radius}`}
            >
              <summary
                className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold"
                style={{ color: theme?.primaryColor }}
              >
                <span>{item.question}</span>
                <span
                  aria-hidden
                  className="text-2xl leading-none transition-transform group-open:rotate-45"
                  style={{ color: theme?.primaryColor }}
                >
                  +
                </span>
              </summary>
              <p
                className="mt-3 leading-relaxed"
                style={{ color: theme?.textColor ?? '#4A4A4A' }}
              >
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
