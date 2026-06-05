import { useCallback, useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SignIn, useAuth, useClerk, useUser } from '@clerk/react';
import { mintBridgeHandoff } from '#/lib/api';
import { getPrimaryHost, isPrimaryHost } from '#/lib/host';

interface SearchParams {
  return_to?: string;
}

/**
 * Sign-in route. Only rendered when the page is loaded on the primary host
 * (e.g. customer.runyourtable.com). On tenant hosts, a click on "Sign in"
 * redirects here, the shopper authenticates with Clerk, and we mint a
 * handoff token + redirect back to `return_to` with `#token=...` in the URL.
 *
 * If the shopper is *already* signed in when they hit this route, we don't
 * render the Clerk <SignIn> component (it would detect the existing session
 * and auto-redirect to its application home, bypassing our handoff). Instead
 * we show a small chooser — Continue as {them}, or "Use a different account"
 * (Clerk signOut → the <SignIn> form renders so they can pick another email/SSO).
 */
export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    return_to: typeof search.return_to === 'string' ? search.return_to : undefined,
  }),
  component: SignInPage,
});

function SignInPage() {
  const { return_to } = Route.useSearch();
  const { isLoaded, isSignedIn } = useAuth();

  // Defensive: if someone hits /sign-in on a tenant host (shouldn't happen
  // via normal navigation), bounce to the primary so Clerk loads correctly.
  if (!isPrimaryHost()) {
    const primary = getPrimaryHost();
    const target = `${window.location.protocol}//${primary}/sign-in${
      return_to ? `?return_to=${encodeURIComponent(return_to)}` : ''
    }`;
    window.location.replace(target);
    return null;
  }

  if (!isLoaded) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6 text-sm text-[var(--color-muted)]">
        Loading…
      </div>
    );
  }

  // Already signed in: hand off back to the tenant immediately. Don't render
  // the Clerk <SignIn> component — it would see the live session and auto-
  // redirect to its application home, bypassing our handoff.
  if (isSignedIn) {
    return <AlreadySignedIn returnTo={return_to} />;
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6">
      <SignIn
        routing="hash"
        // Force Clerk back to THIS page after auth (overriding any redirect_url
        // and Clerk's default app-home redirect) so HandoffOnSignIn can mint the
        // bridge token. Renamed from afterSignInUrl/afterSignUpUrl in Clerk v6.
        forceRedirectUrl={window.location.href}
        signUpForceRedirectUrl={window.location.href}
      />
      <HandoffOnSignIn returnTo={return_to} />
    </div>
  );
}

/**
 * Watches Clerk auth state. Once signed in, mints a handoff token and
 * redirects to `return_to` with the token in the URL fragment.
 */
function HandoffOnSignIn({ returnTo }: { returnTo: string | undefined }) {
  const { isSignedIn, getToken } = useAuth();

  useEffect(() => {
    if (!isSignedIn || !returnTo) return;

    let cancelled = false;
    async function handoff() {
      try {
        const tenantOrigin = new URL(returnTo!).origin;
        const clerkToken = await getToken();
        if (!clerkToken) return;
        const { token } = await mintBridgeHandoff(clerkToken, tenantOrigin);
        if (cancelled) return;
        // Fragment, not query string — keeps the token out of the Referer
        // header on any subsequent navigation away from the page.
        const target = new URL(returnTo!);
        target.hash = `token=${token}`;
        window.location.replace(target.toString());
      } catch (err) {
        console.error('Bridge handoff failed:', err);
      }
    }

    void handoff();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, returnTo, getToken]);

  return null;
}

/**
 * Shown when the shopper is already signed in. With a return_to (the normal
 * tenant flow), we offer a choice instead of auto-continuing: Continue as the
 * current account, or "Use a different account" — which signs out of Clerk so
 * the <SignIn> form renders and they can pick a different email/SSO. Without a
 * return_to (someone hit /sign-in directly), just expose session management.
 */
function AlreadySignedIn({ returnTo }: { returnTo: string | undefined }) {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [continuing, setContinuing] = useState(false);

  const email = user?.primaryEmailAddress?.emailAddress ?? user?.username ?? null;

  const handoff = useCallback(async () => {
    if (!returnTo) return;
    setContinuing(true);
    try {
      const tenantOrigin = new URL(returnTo).origin;
      const clerkToken = await getToken();
      if (!clerkToken) {
        setContinuing(false);
        return;
      }
      const { token } = await mintBridgeHandoff(clerkToken, tenantOrigin);
      // Fragment, not query string — keeps the token out of the Referer header.
      const target = new URL(returnTo);
      target.hash = `token=${token}`;
      window.location.replace(target.toString());
    } catch (err) {
      console.error('Bridge handoff failed:', err);
      setContinuing(false);
    }
  }, [returnTo, getToken]);

  // No tenant context — only reason to be here is to manage the Clerk session.
  if (!returnTo) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-[var(--color-muted)]">You're signed in. Visit a restaurant's site to order.</p>
        <button
          onClick={() => void signOut()}
          className="rounded border border-[var(--color-border)] px-4 py-2 text-sm font-semibold hover:bg-[var(--color-surface)]"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-[var(--color-muted)]">
        {email ? (
          <>
            Signed in as <span className="font-semibold text-[var(--color-primary)]">{email}</span>
          </>
        ) : (
          "You're already signed in."
        )}
      </p>
      <button
        onClick={() => void handoff()}
        disabled={continuing}
        className="w-full rounded bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
      >
        {continuing ? 'Continuing…' : 'Continue'}
      </button>
      <button
        onClick={() => void signOut()}
        disabled={continuing}
        className="text-xs font-semibold text-[var(--color-primary)] underline-offset-2 hover:underline disabled:opacity-60"
      >
        Use a different account
      </button>
    </div>
  );
}
