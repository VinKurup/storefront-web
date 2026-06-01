import type { StorefrontTheme, Restaurant } from '#/lib/api';
import { borderRadiusClass, primary, headingFontFamily, typographyClass, contrastText } from './theme-utils';

interface SplitHeroSectionProps {
  props: Record<string, unknown>;
  theme?: StorefrontTheme;
  restaurant: Restaurant;
}

/**
 * Two-column hero: copy on one side, image on the other. An alternative to the
 * full-bleed HeroSection when the restaurant has a strong food/interior photo
 * but doesn't want it as a darkened background.
 */
export function SplitHeroSection({ props, theme, restaurant }: SplitHeroSectionProps) {
  const headline = (props.headline as string) || restaurant.name;
  const subtitle =
    (props.subtitle as string) || `${restaurant.address}, ${restaurant.city}`;
  const image = props.image as string | undefined;
  const imageSide = (props.imageSide as string) === 'left' ? 'left' : 'right';
  const ctaText = (props.ctaText as string) || 'See the menu';

  const radius = borderRadiusClass(theme);

  const handleCta = () => {
    const menuEl = document.querySelector('[data-section="menu"]');
    if (menuEl) menuEl.scrollIntoView({ behavior: 'smooth' });
  };

  const imageBlock = image && (
    <div className="flex-1">
      <img
        src={image}
        alt={headline}
        // Above-the-fold hero image — eager + high priority for LCP.
        fetchPriority="high"
        decoding="async"
        className={`h-72 w-full object-cover md:h-[420px] ${radius}`}
      />
    </div>
  );

  const copyBlock = (
    <div className="flex flex-1 flex-col justify-center">
      <h1
        className={typographyClass('display', theme)}
        style={{
          color: theme?.primaryColor,
          fontFamily: headingFontFamily(theme),
        }}
      >
        {headline}
      </h1>
      <p className={`mt-4 ${typographyClass('subtitle', theme)}`} style={{ color: theme?.textColor ?? '#4A4A4A' }}>
        {subtitle}
      </p>
      <button
        type="button"
        onClick={handleCta}
        className={`mt-6 inline-block self-start px-8 py-3 text-lg font-semibold transition hover:opacity-90 ${radius}`}
        style={{ backgroundColor: primary(theme), color: contrastText(primary(theme)) }}
      >
        {ctaText}
      </button>
    </div>
  );

  return (
    <section className="px-6 py-14 sm:py-20" style={{ backgroundColor: theme?.backgroundColor }}>
      <div
        className={`mx-auto flex max-w-6xl flex-col gap-10 md:flex-row md:items-center ${
          imageSide === 'left' ? 'md:flex-row-reverse' : ''
        }`}
      >
        {copyBlock}
        {imageBlock}
      </div>
    </section>
  );
}
