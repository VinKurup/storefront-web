import { useEffect, useState } from 'react';
import { useBridgeSession } from '#/lib/bridge-session';
import { fetchMarketingOptInStatus, setMarketingOptIn } from '#/lib/api';

interface Props {
  restaurantName: string;
}

/**
 * Post-Clerk-signin opt-in prompt.
 *
 * Shows once per shopper / restaurant when:
 *  - Bridge session is loaded and the visitor is signed in
 *  - Server says marketingOptIn=false for this org
 *  - The shopper hasn't already dismissed it (localStorage)
 *
 * On Yes: POST flips the Customer's marketingOptIn=true and the banner
 * disappears. On No thanks: we record a localStorage dismissal so they
 * don't see it again on this device. Per the lean-pilot decision, we
 * intentionally don't add a marketingPromptedAt schema column — a fresh
 * device will re-ask, which is acceptable for now.
 *
 * No banner is shown to anonymous visitors — they don't have a Customer row
 * to flip, and checkout's own checkbox covers their opt-in surface.
 */
export function MarketingOptInBanner({ restaurantName }: Props) {
  const { session, loading } = useBridgeSession();
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (loading || !session) {
      setVisible(false);
      return;
    }
    const dismissKey = `mkt-optin-dismissed:${session.organizationId}:${session.shopperId}`;
    if (typeof window !== 'undefined' && window.localStorage.getItem(dismissKey)) {
      setVisible(false);
      return;
    }
    let cancelled = false;
    // fetchMarketingOptInStatus returns null on any failure (incl. network), so
    // a blip just yields status=null → no banner. No .catch() needed here.
    void fetchMarketingOptInStatus().then((status) => {
      if (cancelled) return;
      // Show only when explicit consent is missing. hasCustomerRow=false also
      // counts as "ask them" — they signed in but haven't ordered, and we
      // shouldn't quietly never ask.
      setVisible(!!status && !status.optedIn);
    });
    return () => {
      cancelled = true;
    };
  }, [session, loading]);

  if (!visible || !session) return null;

  const dismiss = () => {
    const key = `mkt-optin-dismissed:${session.organizationId}:${session.shopperId}`;
    try {
      window.localStorage.setItem(key, '1');
    } catch {
      // localStorage unavailable (private mode etc.) — accept that we may re-ask next page load.
    }
    setVisible(false);
  };

  const accept = async () => {
    setSubmitting(true);
    setError(false);
    try {
      const result = await setMarketingOptIn('post-signin');
      if (result.ok) {
        // Treat success as permanent dismissal — server is now the source of truth.
        dismiss();
      } else {
        setError(true);
      }
    } catch {
      // The visitor tapped "Yes" and is waiting — surface the failure and leave
      // the banner open so they can retry, rather than silently dropping it.
      setError(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <p className="text-[var(--color-primary)]">
          Want updates from {restaurantName}? We'll only email when there's something worth saying.
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={dismiss}
            disabled={submitting}
            className="rounded px-3 py-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] disabled:opacity-50"
          >
            No thanks
          </button>
          <button
            type="button"
            onClick={accept}
            disabled={submitting}
            className="rounded bg-[var(--color-primary)] px-3 py-1 text-xs font-medium text-white transition hover:bg-gray-800 disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Yes, email me'}
          </button>
        </div>
        {error && (
          <p className="w-full text-xs text-red-500">
            Couldn't save that — please try again.
          </p>
        )}
      </div>
    </div>
  );
}
