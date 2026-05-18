import { useEffect } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SignIn, useAuth } from '@clerk/react';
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
 */
export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    return_to: typeof search.return_to === 'string' ? search.return_to : undefined,
  }),
  component: SignInPage,
});

function SignInPage() {
  const { return_to } = Route.useSearch();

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

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6">
      <SignIn
        routing="hash"
        afterSignInUrl={window.location.href}
        afterSignUpUrl={window.location.href}
      />
      <HandoffOnSignIn returnTo={return_to} />
    </div>
  );
}

/**
 * Watches Clerk auth state. Once signed in, mints a handoff token and
 * redirects to `return_to` with the token in the URL fragment. If no
 * return_to is provided, stays on the primary (user can navigate manually).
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
