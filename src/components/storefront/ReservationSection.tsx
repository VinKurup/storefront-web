import type { StorefrontTheme, Restaurant } from '#/lib/api';
import { sectionPadding, borderRadiusClass, primary, headingFontFamily, typographyClass, contrastText } from './theme-utils';

interface ReservationSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
  restaurant: Restaurant;
}

/**
 * Reservations CTA. Two modes:
 *   - external: link out to OpenTable/Resy/Tock/etc
 *   - call: tap-to-call the restaurant
 * The default ("call") works for any restaurant without setup, since we always
 * have their phone number on file.
 */
export function ReservationSection({ props, theme, restaurant }: ReservationSectionProps) {
  const heading = (props.heading as string) || 'Book a table';
  const text = (props.text as string) || 'Reserve your spot for a great meal.';
  const mode = (props.mode as string) || 'call';
  const externalUrl = props.externalUrl as string | undefined;
  const buttonText =
    (props.buttonText as string) ||
    (mode === 'external' ? 'Reserve a table' : `Call ${restaurant.phone}`);

  const radius = borderRadiusClass(theme);
  const href =
    mode === 'external' && externalUrl
      ? externalUrl
      : `tel:${restaurant.phone.replace(/[^\d+]/g, '')}`;

  return (
    <section className={sectionPadding(theme)} style={{ backgroundColor: theme?.backgroundColor }}>
      <div className="mx-auto max-w-3xl text-center">
        <h2
          className={typographyClass('sectionHeading', theme)}
          style={{
            color: theme?.primaryColor,
            fontFamily: headingFontFamily(theme),
          }}
        >
          {heading}
        </h2>
        <p className={`mt-3 ${typographyClass('subtitle', theme)}`} style={{ color: theme?.textColor ?? '#4A4A4A' }}>
          {text}
        </p>
        <a
          href={href}
          target={mode === 'external' ? '_blank' : undefined}
          rel={mode === 'external' ? 'noopener noreferrer' : undefined}
          className={`mt-6 inline-block px-8 py-3 text-lg font-semibold transition hover:opacity-90 ${radius}`}
          style={{ backgroundColor: primary(theme), color: contrastText(primary(theme)) }}
        >
          {buttonText}
        </a>
      </div>
    </section>
  );
}
