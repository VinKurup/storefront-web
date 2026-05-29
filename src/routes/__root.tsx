import { Outlet, createRootRouteWithContext } from '@tanstack/react-router';
import { ClerkProvider } from '@clerk/react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { fetchStorefrontByHost } from '#/lib/api';
import { BridgeSessionProvider } from '#/lib/bridge-session';
import { isPrimaryHost } from '#/lib/host';
import { MarketingOptInBanner } from '#/components/MarketingOptInBanner';

interface RouterContext {
  queryClient: QueryClient;
}

const PUBLISHABLE_KEY =
  import.meta.env.VITE_SHOPPER_CLERK_PUBLISHABLE_KEY ||
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

/**
 * Cached query for the storefront keyed by the current hostname. Used by both
 * `index.tsx` and `menu.tsx` so they share one fetch per page load.
 */
export const storefrontByHostQuery = (host: string) =>
  queryOptions({
    queryKey: ['storefront', 'by-host', host],
    queryFn: () => fetchStorefrontByHost(host),
    staleTime: 5 * 60 * 1000,
  });

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  loader: ({ context }) => {
    // Primary host has no storefront — skip the lookup to avoid a 404 on
    // /sign-in and similar non-tenant routes.
    if (isPrimaryHost()) return null;
    return context.queryClient.ensureQueryData(storefrontByHostQuery(window.location.host));
  },
});

function RootLayout() {
  // Primary host: render Clerk (sign-in lives here). No bridge session.
  if (isPrimaryHost()) {
    if (!PUBLISHABLE_KEY) {
      return (
        <div className="mx-auto max-w-2xl p-10 text-center text-sm text-[var(--color-muted)]">
          Missing <code>VITE_SHOPPER_CLERK_PUBLISHABLE_KEY</code>. Set it in your env.
        </div>
      );
    }
    return (
      <ClerkProvider publishableKey={PUBLISHABLE_KEY}>
        <Outlet />
      </ClerkProvider>
    );
  }

  // Tenant host: bridge session, no Clerk on this origin.
  return (
    <BridgeSessionProvider>
      <TenantShell />
    </BridgeSessionProvider>
  );
}

function TenantShell() {
  // The root loader already ensured this query is in cache — useQuery here
  // is just a typed read, no extra fetch.
  const { data } = useQuery(storefrontByHostQuery(window.location.host));
  const restaurantName = data?.restaurant?.name;
  return (
    <>
      {restaurantName && <MarketingOptInBanner restaurantName={restaurantName} />}
      <Outlet />
    </>
  );
}
