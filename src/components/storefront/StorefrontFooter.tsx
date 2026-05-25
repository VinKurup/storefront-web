import type { StorefrontFooter as StorefrontFooterConfig, StorefrontTheme, Restaurant } from '#/lib/api'

interface StorefrontFooterProps {
  footer: StorefrontFooterConfig
  theme?: StorefrontTheme
  restaurant: Restaurant
}

const PLATFORM_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  twitter: 'X',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
}

/**
 * Top-level footer chrome (Storefront.footer, not a section). Renders after
 * the last section in normal flow.
 */
export function StorefrontFooter({ footer, theme, restaurant }: StorefrontFooterProps) {
  const text = footer.text || `© ${new Date().getFullYear()} ${restaurant.name}. All rights reserved.`
  const showPoweredBy = footer.showPoweredBy !== false
  const socialLinks = footer.socialLinks ?? []
  const platformDomain = import.meta.env.VITE_BASE_DOMAIN || 'runyourtable.com'

  return (
    <footer
      className="border-t px-4 py-8 text-center text-sm"
      style={{
        borderColor: theme?.primaryColor ? `${theme.primaryColor}15` : '#E5E5E5',
        color: theme?.textColor ?? '#71717A',
      }}
    >
      {socialLinks.length > 0 && (
        <div className="mb-4 flex justify-center gap-4 text-xs">
          {socialLinks.map((link, idx) => (
            <a
              key={idx}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline opacity-80 hover:opacity-100"
            >
              {PLATFORM_LABELS[link.platform] ?? link.platform}
            </a>
          ))}
        </div>
      )}
      <p>{text}</p>
      <div className="mt-3 flex justify-center gap-4 text-xs">
        <a
          href={`https://${platformDomain}/privacy`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline opacity-70 hover:opacity-100"
        >
          Privacy Policy
        </a>
        <a
          href={`https://${platformDomain}/terms`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline opacity-70 hover:opacity-100"
        >
          Terms of Service
        </a>
      </div>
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
