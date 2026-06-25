import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { redeemBridgeHandoff, fetchBridgeSession, logoutBridgeSession } from './api';
import { captureAttributionFromUrl } from './attribution';

/**
 * Tenant-origin bridge session state. Populated either by reading the
 * `#token=...` fragment on first load (post-redirect from the primary), or
 * by fetching the existing cookie-backed session on subsequent loads.
 *
 * The csrfToken is held in memory only — it is the double-submit pair to the
 * httpOnly session cookie and must be sent in the `X-CSRF-Token` header on
 * state-changing requests.
 */
export interface BridgeSession {
  shopperId: string;
  organizationId: string;
  csrfToken: string;
}

interface BridgeSessionContextValue {
  session: BridgeSession | null;
  /** True while we're checking the existing session or redeeming a handoff. */
  loading: boolean;
  signOut: () => Promise<void>;
}

const BridgeSessionContext = createContext<BridgeSessionContextValue | null>(null);

export function BridgeSessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<BridgeSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      // Capture a marketing-link attribution token (?t=...) before anything
      // else strips the query string. Best-effort; never blocks session setup.
      captureAttributionFromUrl();

      // Step 1: handoff token in URL fragment? Consume it.
      const hash = window.location.hash;
      const match = /(?:^|&)token=([a-f0-9]+)/i.exec(hash.startsWith('#') ? hash.slice(1) : hash);
      if (match) {
        const token = match[1];
        try {
          const result = await redeemBridgeHandoff(token);
          // Strip the fragment now that we've successfully consumed it.
          // Stripping BEFORE redeem (the obvious shape) breaks StrictMode:
          // the remount sees an empty hash and falls through to
          // fetchBridgeSession before the first redeem's setSession has
          // had a chance to fire. Strip-after-redeem + redeem dedupe in
          // api.ts means both StrictMode mounts see the token and resolve
          // to the same session.
          if (window.location.hash.includes(`token=${token}`)) {
            history.replaceState(null, '', window.location.pathname + window.location.search);
          }
          // No cancelled-guard: in StrictMode, this fires on both the dead
          // and live instances. The dead one's setter is a no-op; the live
          // one actually updates state.
          setSession({
            shopperId: result.shopperId,
            organizationId: result.organizationId,
            csrfToken: result.csrfToken,
          });
          setLoading(false);
          return;
        } catch (err) {
          console.warn('Bridge handoff redeem failed:', err);
        }
      }

      // Step 2: no token — check if there's already a session cookie.
      // fetchBridgeSession returns null for anonymous visitors (no cookie /
      // expired) and only throws on transport failure or origin mismatch.
      try {
        const existing = await fetchBridgeSession();
        if (!cancelled && existing) {
          setSession({
            shopperId: existing.shopperId,
            organizationId: existing.organizationId,
            csrfToken: existing.csrfToken,
          });
        }
      } catch (err) {
        console.warn('Bridge session fetch failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await logoutBridgeSession().catch(() => {});
    setSession(null);
  }, []);

  return (
    <BridgeSessionContext.Provider value={{ session, loading, signOut }}>
      {children}
    </BridgeSessionContext.Provider>
  );
}

export function useBridgeSession(): BridgeSessionContextValue {
  const ctx = useContext(BridgeSessionContext);
  if (!ctx) {
    throw new Error('useBridgeSession must be used within a BridgeSessionProvider');
  }
  return ctx;
}
