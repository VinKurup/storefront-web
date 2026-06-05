/**
 * Host detection for the shopper auth bridge.
 *
 * The primary host (e.g. `customer.runyourtable.com`) is where Clerk runs.
 * All other hosts are tenant origins — they receive a bridge session via the
 * handoff/redeem flow and never load Clerk themselves.
 *
 * In dev, set `VITE_PRIMARY_HOST=customer.localhost:5173` (or similar) to
 * exercise the same flow locally. If unset, defaults to the production host.
 */

const DEFAULT_PRIMARY_HOST = 'customer.runyourtable.com';

let warnedMissingDevHost = false;

export function getPrimaryHost(): string {
  const configured = import.meta.env.VITE_PRIMARY_HOST as string | undefined;
  if (!configured && import.meta.env.DEV && !warnedMissingDevHost) {
    warnedMissingDevHost = true;
    // Falling back to the prod host in dev silently routes sign-in to
    // customer.runyourtable.com, which fails CORS/scheme checks from a
    // *.localhost tenant. Loud warning so this never goes unnoticed.
    console.warn(
      '[host] VITE_PRIMARY_HOST is not set — falling back to prod host (' +
        DEFAULT_PRIMARY_HOST +
        '). Set VITE_PRIMARY_HOST=customer.localhost:5174 in storefront-web/.env.',
    );
  }
  return configured ?? DEFAULT_PRIMARY_HOST;
}

export function getCurrentHost(): string {
  return window.location.host;
}

export function isPrimaryHost(host: string = getCurrentHost()): boolean {
  return host === getPrimaryHost();
}

export function getCurrentOrigin(): string {
  return window.location.origin;
}

/**
 * Build the primary sign-in URL with a return-to back to the current page.
 * Pass `{ switchAccount: true }` to force an account switch — the sign-in route
 * signs out of the existing Clerk session first so the shopper can choose a
 * different email/SSO instead of auto-continuing.
 */
export function buildPrimarySignInUrl(
  returnTo: string = window.location.href,
  opts?: { switchAccount?: boolean },
): string {
  const scheme = window.location.protocol;
  const base = `${scheme}//${getPrimaryHost()}/sign-in?return_to=${encodeURIComponent(returnTo)}`;
  return opts?.switchAccount ? `${base}&switch=1` : base;
}
