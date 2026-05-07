import { Outlet, createRootRouteWithContext } from '@tanstack/react-router';
import { ClerkProvider } from '@clerk/react';
import { queryOptions } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { fetchStorefrontByHost } from '#/lib/api';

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
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(storefrontByHostQuery(window.location.host)),
});

function RootLayout() {
  if (!PUBLISHABLE_KEY) {
    return (
      <div className="mx-auto max-w-2xl p-10 text-center text-sm text-[var(--color-muted)]">
        Missing <code>VITE_SHOPPER_CLERK_PUBLISHABLE_KEY</code>. Set it in your env to render the storefront.
      </div>
    );
  }
  return (
    <ClerkProvider publishableKey={PUBLISHABLE_KEY}>
      <Outlet />
    </ClerkProvider>
  );
}
