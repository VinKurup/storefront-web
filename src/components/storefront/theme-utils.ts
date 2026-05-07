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
