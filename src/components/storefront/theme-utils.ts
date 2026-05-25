import type { StorefrontTheme } from '#/lib/api'

/** Maps borderRadius setting to Tailwind-compatible values */
export function borderRadiusClass(theme?: StorefrontTheme): string {
  switch (theme?.borderRadius) {
    case 'none': return 'rounded-none'
    case 'sm': return 'rounded-sm'
    case 'md': return 'rounded-lg'
    case 'lg': return 'rounded-xl'
    case 'full': return 'rounded-full'
    default: return 'rounded-lg'
  }
}

/** Maps spacing setting to section padding */
export function sectionPadding(theme?: StorefrontTheme): string {
  switch (theme?.spacing) {
    case 'compact': return 'py-8 px-4'
    case 'spacious': return 'py-20 px-4'
    default: return 'py-14 px-4'
  }
}

/** Get primary color with fallback */
export function primary(theme?: StorefrontTheme): string {
  return theme?.primaryColor ?? '#1A1A1A'
}

/** Get accent color with fallback */
export function accent(theme?: StorefrontTheme): string {
  return theme?.accentColor ?? theme?.primaryColor ?? '#C5A059'
}

/** Get background color with fallback */
export function bg(theme?: StorefrontTheme): string {
  return theme?.backgroundColor ?? '#FAFAFA'
}

/** Get text color with fallback */
export function text(theme?: StorefrontTheme): string {
  return theme?.textColor ?? '#1A1A1A'
}

/**
 * Return a `font-family` CSS value for the theme's heading font IF the platform
 * can render it (the API resolved it against the catalog and useTheme loaded the
 * stylesheet). Returns undefined otherwise — section components pass undefined
 * into the inline `fontFamily` style so the platform default takes over instead
 * of leaving an unloadable font name in the cascade.
 */
export function headingFontFamily(theme?: StorefrontTheme): string | undefined {
  return theme?.resolvedFonts?.heading?.cssFamily ?? undefined
}

/** Same as headingFontFamily, but for the body font. */
export function bodyFontFamily(theme?: StorefrontTheme): string | undefined {
  return theme?.resolvedFonts?.body?.cssFamily ?? undefined
}

/**
 * Typography roles — the set of distinct text "jobs" across the storefront.
 * Each section maps its heading/subheading/body to one of these roles and
 * reads classes from the active headingStyle preset. Roles are stable;
 * presets bundle the size/weight/case/tracking decisions per role.
 */
export type TypographyRole =
  | 'display'         // hero headlines, editorial-about heading
  | 'sectionHeading'  // standard section h2 (about, featured, cta, etc.)
  | 'subheading'      // tagline below display/sectionHeading
  | 'subtitle'        // small line under sectionHeading (e.g. featured "Our most popular")
  | 'body'            // paragraph text in content-heavy sections
  | 'caption'         // small text (item descriptions, footer, image captions)

export type HeadingStyle = 'editorial' | 'modern' | 'friendly' | 'classic' | 'heavy'

/**
 * Maps each preset → role → Tailwind classes. Presets bundle the typographic
 * voice of the brand (size + weight + case + tracking + line-height). Adding
 * a new role requires adding it to every preset; adding a new preset only
 * requires defining all roles once.
 *
 * `friendly` is the default and is calibrated to match the historic
 * hardcoded classes (text-3xl font-bold, etc.) so existing storefronts
 * don't visually regress.
 */
const TYPOGRAPHY_PRESETS: Record<HeadingStyle, Record<TypographyRole, string>> = {
  editorial: {
    display: 'text-5xl font-bold uppercase tracking-tight md:text-6xl',
    sectionHeading: 'text-3xl font-bold uppercase tracking-tight md:text-4xl',
    subheading: 'text-2xl font-bold leading-tight md:text-3xl',
    subtitle: 'text-lg font-medium uppercase tracking-wide',
    body: 'text-lg leading-relaxed',
    caption: 'text-sm',
  },
  modern: {
    display: 'text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl',
    sectionHeading: 'text-3xl font-semibold tracking-tight',
    subheading: 'text-xl font-semibold',
    subtitle: 'text-lg',
    body: 'text-lg leading-relaxed',
    caption: 'text-sm',
  },
  friendly: {
    display: 'text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl',
    sectionHeading: 'text-3xl font-bold',
    subheading: 'text-xl font-semibold',
    subtitle: 'text-lg',
    body: 'text-lg leading-relaxed',
    caption: 'text-sm',
  },
  classic: {
    display: 'text-4xl tracking-wide md:text-5xl',
    sectionHeading: 'text-2xl tracking-wide',
    subheading: 'text-xl italic',
    subtitle: 'text-base italic',
    body: 'text-base leading-relaxed',
    caption: 'text-sm',
  },
  heavy: {
    display: 'text-5xl font-black tracking-tight md:text-7xl',
    sectionHeading: 'text-4xl font-black tracking-tight md:text-5xl',
    subheading: 'text-2xl font-extrabold leading-tight md:text-3xl',
    subtitle: 'text-lg font-bold',
    body: 'text-lg leading-relaxed',
    caption: 'text-sm font-medium',
  },
}

function activePreset(theme?: StorefrontTheme): Record<TypographyRole, string> {
  const style = theme?.headingStyle
  if (style && style in TYPOGRAPHY_PRESETS) return TYPOGRAPHY_PRESETS[style]
  return TYPOGRAPHY_PRESETS.friendly
}

/** Tailwind classes for a typography role under the active preset. */
export function typographyClass(role: TypographyRole, theme?: StorefrontTheme): string {
  return activePreset(theme)[role]
}

/**
 * Pick a legible text color (white or near-black) for the given background hex.
 * Used by sections that paint over a user-controlled background (CTA, banners)
 * where the previously-hardcoded `text-white` could disappear on light backgrounds.
 * Uses the WCAG relative-luminance formula.
 */
export function contrastText(backgroundHex: string): string {
  const hex = backgroundHex.replace('#', '').trim()
  if (hex.length !== 3 && hex.length !== 6) return '#FFFFFF'
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  return luminance > 0.5 ? '#1A1A1A' : '#FFFFFF'
}
