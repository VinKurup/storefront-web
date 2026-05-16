import { useEffect } from 'react';
import type { StorefrontTheme } from './api';
import { canonicalGoogleFont } from './google-fonts';

/**
 * Apply a storefront's theme tokens as CSS custom properties on <html>, and
 * lazy-load Google Fonts for the theme's heading + body font choices.
 *
 * Font names in the theme can be ANYTHING (the ingestion pipeline preserves
 * whatever was extracted from the source — paid Adobe Fonts, system fonts,
 * custom Squarespace fonts). We only attempt the Google Fonts URL for names
 * we recognize; unknown names are silently skipped, and the section's CSS
 * fallback chain takes over.
 */
export function useTheme(theme?: StorefrontTheme) {
  useEffect(() => {
    if (!theme) return;
    const root = document.documentElement;
    const props: [string, string | undefined][] = [
      ['--color-primary', theme.primaryColor],
      ['--color-accent', theme.accentColor || theme.primaryColor],
      ['--color-surface', theme.backgroundColor],
      ['--color-text', theme.textColor],
    ];
    for (const [prop, value] of props) {
      if (value) root.style.setProperty(prop, value);
    }

    const loadableFonts = [theme.headingFont, theme.bodyFont]
      .map((f) => canonicalGoogleFont(f))
      .filter((f): f is string => Boolean(f));
    let fontLink: HTMLLinkElement | null = null;
    if (loadableFonts.length > 0) {
      const families = loadableFonts
        .map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700`)
        .join('&');
      fontLink = document.createElement('link');
      fontLink.rel = 'stylesheet';
      fontLink.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
      fontLink.id = 'storefront-brand-fonts';
      if (!document.getElementById('storefront-brand-fonts')) {
        document.head.appendChild(fontLink);
      }
    }

    return () => {
      for (const [prop] of props) root.style.removeProperty(prop);
      fontLink?.remove();
    };
  }, [theme]);
}
