import { useEffect, useState } from 'react';

/**
 * Subscribe to a CSS media query. Returns whether it currently matches.
 * SSR-safe: returns `false` until mounted (no `window` during prerender).
 *
 * Used by OrderFlow to branch desktop (side-by-side cart) vs mobile
 * (bottom-sheet cart) at the same 768px breakpoint as Tailwind's `md:`.
 * We can't use CSS `hidden`/`md:` to render the cart in both places because
 * the checkout form and Stripe Elements must mount exactly once.
 */
export function useMediaQuery(query: string): boolean {
  // Read the real match synchronously on first render (the storefront is a
  // client SPA, so `window` exists). Starting at `false` would make callers
  // briefly compute the mobile layout on desktop, flickering on mount.
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
