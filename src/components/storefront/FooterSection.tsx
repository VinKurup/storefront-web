import type { StorefrontTheme, Restaurant } from '#/lib/api'
import { typographyClass } from './theme-utils'

interface FooterSectionProps {
  props: Record<string, unknown>
  theme?: StorefrontTheme
  restaurant: Restaurant
}

export function FooterSection({ props, theme, restaurant }: FooterSectionProps) {
  const text = (props.text as string) || `\u00A9 ${new Date().getFullYear()} ${restaurant.name}. All rights reserved.`
  const showPoweredBy = props.showPoweredBy !== false

  return (
    <footer
      className={`border-t px-4 py-8 text-center ${typographyClass('caption', theme)}`}
      style={{
        borderColor: theme?.primaryColor ? `${theme.primaryColor}15` : '#E5E5E5',
        color: theme?.textColor ?? '#71717A',
      }}
    >
      <p>{text}</p>
      {showPoweredBy && (
        <p className="mt-2 opacity-60">
          Powered by{' '}
          <a href={`https://${import.meta.env.VITE_BASE_DOMAIN || 'runyourtable.com'}`} className="underline hover:opacity-80">
            RunYourTable
          </a>
        </p>
      )}
    </footer>
  )
}
