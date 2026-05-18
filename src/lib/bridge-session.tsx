import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { redeemBridgeHandoff, fetchBridgeSession, logoutBridgeSession } from './api';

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
      // Step 1: handoff token in URL fragment? Consume it.
      const hash = window.location.hash;
      const match = /(?:^|&)token=([a-f0-9]+)/i.exec(hash.startsWith('#') ? hash.slice(1) : hash);
      if (match) {
        const token = match[1];
        // Strip the fragment immediately so a reload doesn't try to redeem twice.
        history.replaceState(null, '', window.location.pathname + window.location.search);
        try {
          const result = await redeemBridgeHandoff(token);
          if (!cancelled) {
            setSession({
              shopperId: result.shopperId,
              organizationId: result.organizationId,
              csrfToken: result.csrfToken,
            });
            setLoading(false);
            return;
          }
        } catch (err) {
          console.warn('Bridge handoff redeem failed:', err);
        }
      }

      // Step 2: no token — check if there's already a session cookie.
      try {
        const existing = await fetchBridgeSession();
        if (!cancelled) {
          setSession(existing);
        }
      } catch {
        // Not signed in — no session.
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
