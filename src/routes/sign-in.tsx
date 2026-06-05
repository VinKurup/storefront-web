import { useEffect } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SignIn, useAuth, useClerk } from '@clerk/react';
import { mintBridgeHandoff } from '#/lib/api';
import { getPrimaryHost, isPrimaryHost } from '#/lib/host';

interface SearchParams {
  return_to?: string;
  switch?: boolean;
}

/**
 * Sign-in route. Only rendered when the page is loaded on the primary host
 * (e.g. customer.runyourtable.com). On tenant hosts, a click on "Sign in"
 * redirects here, the shopper authenticates with Clerk, and we mint a handoff
 * token + redirect back to `return_to` with `#token=...` in the URL.
 *
 * Already-signed-in shoppers complete the handoff immediately (this is also the
 * completion step after a fresh Clerk login — Clerk reloads this route with the
 * session active). The `switch` flag (from a "Use a different account" link)
 * signs out of Clerk first so the <SignIn> form renders and they can pick a
 * different email/SSO; the flag is then stripped so re-auth doesn't loop.
 */
export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    return_to: typeof search.return_to === 'string' ? search.return_to : undefined,
    switch: search.switch === '1' || search.switch === 'true' || search.switch === true ? true : undefined,
  }),
  component: SignInPage,
});

function SignInPage() {
  const { return_to, switch: wantsSwitch } = Route.useSearch();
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

  // Explicit "use a different account": sign out of Clerk first, then fall
  // through to the <SignIn> form (with ?switch stripped to avoid a loop).
  if (isSignedIn && wantsSwitch) {
    return <SwitchAccount />;
  }

  // Already signed in: complete the handoff back to the tenant. Don't render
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
        // and Clerk's default app-home redirect) so the handoff can run.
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
 * "Use a different account": sign out of the current Clerk session, then reload
 * this route with `?switch` removed so the <SignIn> form renders and the shopper
 * can pick a different email/SSO. Stripping the flag prevents a sign-out loop
 * after they re-authenticate (the post-login redirect lands on a clean URL,
 * which flows through the normal handoff).
 */
function SwitchAccount() {
  const { signOut } = useClerk();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await signOut();
      } finally {
        if (cancelled) return;
        const url = new URL(window.location.href);
        url.searchParams.delete('switch');
        window.location.replace(url.toString());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [signOut]);

  return (
    <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6 text-sm text-[var(--color-muted)]">
      Switching account…
    </div>
  );
}

/**
 * Shown when the shopper is already signed in. With a return_to (the normal
 * tenant flow), fire the handoff and redirect back. Without one (someone hit
 * /sign-in directly), show a minimal sign-out option — the only reason to be
 * here without a return_to is to manage the Clerk session itself.
 */
function AlreadySignedIn({ returnTo }: { returnTo: string | undefined }) {
  const { getToken } = useAuth();
  const { signOut } = useClerk();

  useEffect(() => {
    if (!returnTo) return;

    let cancelled = false;
    async function handoff() {
      try {
        const tenantOrigin = new URL(returnTo!).origin;
        const clerkToken = await getToken();
        if (!clerkToken) return;
        const { token } = await mintBridgeHandoff(clerkToken, tenantOrigin);
        if (cancelled) return;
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
  }, [returnTo, getToken]);

  if (returnTo) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6 text-sm text-[var(--color-muted)]">
        Signing you in…
      </div>
    );
  }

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
