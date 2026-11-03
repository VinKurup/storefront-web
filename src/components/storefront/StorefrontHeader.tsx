import { useState, useEffect } from 'react'
import type { StorefrontHeader as StorefrontHeaderConfig, StorefrontTheme, Restaurant } from '#/lib/api'

interface StorefrontHeaderProps {
  header: StorefrontHeaderConfig
  theme?: StorefrontTheme
  restaurant: Restaurant
}

/**
 * Sticky top-of-page chrome. Logo + anchor nav. Lives outside the sections
 * array because it persists while customers scroll. Each navItem.anchor is
 * a section.id; clicking smooth-scrolls to that section.
 */
export function StorefrontHeader({ header, theme, restaurant }: StorefrontHeaderProps) {
  const sticky = header.sticky !== false
  const navItems = header.navItems ?? []
  const [scrolled, setScrolled] = useState(false)

  // Once the user scrolls past the hero edge, shrink the chrome and fade the
  // background so the page content shows through faintly behind the sticky bar.
  useEffect(() => {
    if (!sticky) return
    const onScroll = () => setScrolled(window.scrollY > 32)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [sticky])

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, anchor: string) => {
    e.preventDefault()
    const el = document.getElementById(anchor)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const baseBg = theme?.backgroundColor ?? '#FFFFFF'
  // Append alpha to a 6-digit hex when scrolled — modern browsers parse #RRGGBBAA.
  const bg = scrolled && /^#[0-9A-Fa-f]{6}$/.test(baseBg) ? `${baseBg}E6` : baseBg

  return (
    <header
      className={`${sticky ? 'sticky top-0' : ''} z-40 transition-[box-shadow,backdrop-filter] duration-200 ${scrolled ? 'shadow-sm backdrop-blur-md' : ''}`}
      style={{
        backgroundColor: bg,
        color: theme?.textColor ?? '#1A1A1A',
        borderBottom: theme?.primaryColor ? `1px solid ${theme.primaryColor}15` : '1px solid #E5E5E5',
      }}
    >
      <div
        className={`mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 transition-[padding] duration-200 ${
          scrolled ? 'py-2' : 'py-4 md:py-5'
        }`}
      >
        <a href="#" className="flex items-center gap-2 font-semibold" style={{ color: theme?.primaryColor ?? 'inherit' }}>
          {header.logoUrl ? (
            <img
              src={header.logoUrl}
              alt={restaurant.name}
              className={`object-contain transition-[height,max-width] duration-200 ${
                scrolled ? 'h-9 max-w-[140px] md:h-10 md:max-w-[160px]' : 'h-14 max-w-[200px] md:h-20 md:max-w-[280px]'
              }`}
            />
          ) : (
            <span
              className={`transition-[font-size] duration-200 ${scrolled ? 'text-lg md:text-xl' : 'text-2xl md:text-3xl'}`}
              style={{ fontFamily: theme?.headingFont ?? 'inherit' }}
            >
              {restaurant.name}
            </span>
          )}
        </a>
        {navItems.length > 0 && (
          <nav
            className={`flex items-center gap-5 text-sm ${header.layout === 'spread' ? 'flex-1 justify-evenly' : ''}`}
          >
            {navItems.map((item, idx) => (
              <a
                key={idx}
                href={`#${item.anchor}`}
                onClick={(e) => handleNavClick(e, item.anchor)}
                className="opacity-80 transition hover:opacity-100"
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </div>
    </header>
  )
}
