import { useEffect } from 'react';
import type { StorefrontTheme } from './api';

/**
 * Apply a storefront's theme tokens as CSS custom properties on <html>, and
 * lazy-load Google Fonts for the theme's heading + body font choices.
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

    const fonts = [theme.headingFont, theme.bodyFont].filter(Boolean) as string[];
    let fontLink: HTMLLinkElement | null = null;
    if (fonts.length > 0) {
      const families = fonts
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
