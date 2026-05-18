import type { StorefrontTheme, Restaurant } from '#/lib/api';
import { sectionPadding, borderRadiusClass, primary, headingFontFamily, typographyClass, contrastText } from './theme-utils';

interface ReservationSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
  restaurant: Restaurant;
  /**
   * Optional drawer-open callback for `mode: "native"`. When provided (the
   * common case: rendered inside SectionRenderer on the storefront home), the
   * CTA opens the ReservationDrawer in-place instead of navigating to /book.
   * Falls back to an anchor link when absent.
   */
  onReserveClick?: () => void;
}

/**
 * Reservations CTA. Three modes:
 *   - native: send customers to our built-in booking flow — either opens the
 *     ReservationDrawer (when onReserveClick is provided) or navigates to
 *     /book as a fallback. Requires the restaurant to have turned on
 *     acceptsReservations and configured buckets.
 *   - external: link out to OpenTable/Resy/Tock/etc
 *   - call: tap-to-call the restaurant — the safest fallback since we always
 *     have a phone number on file
 *
 * If the agent picks "native" but the restaurant hasn't enabled reservations,
 * we fall back to "call" so the button still does something useful.
 */
export function ReservationSection({ props, theme, restaurant, onReserveClick }: ReservationSectionProps) {
  const heading = (props.heading as string) || 'Book a table';
  const text = (props.text as string) || 'Reserve your spot for a great meal.';
  const requestedMode = (props.mode as string) || 'call';
  // Downgrade native → call when the restaurant hasn't turned reservations on.
  const mode =
    requestedMode === 'native' && !restaurant.acceptsReservations ? 'call' : requestedMode;
  const externalUrl = props.externalUrl as string | undefined;
  const buttonText =
    (props.buttonText as string) ||
    (mode === 'call' ? `Call ${restaurant.phone}` : 'Reserve a table');

  const radius = borderRadiusClass(theme);
  const baseClasses = `mt-6 inline-block px-8 py-3 text-lg font-semibold transition hover:opacity-90 ${radius}`;
  const baseStyle = { backgroundColor: primary(theme), color: contrastText(primary(theme)) };

  const cta =
    mode === 'native' && onReserveClick ? (
      <button onClick={onReserveClick} className={baseClasses} style={baseStyle}>
        {buttonText}
      </button>
    ) : (
      <a
        href={
          mode === 'native'
            ? '/book'
            : mode === 'external' && externalUrl
              ? externalUrl
              : `tel:${restaurant.phone.replace(/[^\d+]/g, '')}`
        }
        target={mode === 'external' ? '_blank' : undefined}
        rel={mode === 'external' ? 'noopener noreferrer' : undefined}
        className={baseClasses}
        style={baseStyle}
      >
        {buttonText}
      </a>
    );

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
        {cta}
      </div>
    </section>
  );
}
