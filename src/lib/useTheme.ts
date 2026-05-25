import { useEffect } from 'react';
import type { StorefrontTheme } from './api';

/**
 * Apply a storefront's theme tokens as CSS custom properties on <html>, and
 * lazy-load the brand's web fonts.
 *
 * Font resolution happens server-side: the API checks each theme font against
 * the canonical catalog and hands back `theme.resolvedFonts.stylesheets` — the
 * CDN URLs to load (Google and/or Fontshare). Unrecognized fonts (e.g. a paid
 * Adobe Font from an imported Squarespace site) produce no stylesheet, and the
 * section's CSS fallback chain takes over. The renderer holds no font list of
 * its own.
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

    const links: HTMLLinkElement[] = [];
    const stylesheets = theme.resolvedFonts?.stylesheets ?? [];
    stylesheets.forEach((href, i) => {
      const id = `storefront-brand-fonts-${i}`;
      if (document.getElementById(id)) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.id = id;
      document.head.appendChild(link);
      links.push(link);
    });

    return () => {
      for (const [prop] of props) root.style.removeProperty(prop);
      for (const link of links) link.remove();
    };
  }, [theme]);
}
