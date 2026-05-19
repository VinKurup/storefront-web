import { createFileRoute, redirect } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { StorefrontView } from '#/components/storefront/StorefrontView';
import { isPrimaryHost } from '#/lib/host';
import { storefrontByHostQuery } from './__root';

export const Route = createFileRoute('/')({
  component: StorefrontHome,
  loader: async ({ context }) => {
    // The primary auth host has no storefront — the only legitimate page
    // there is /sign-in. Anyone hitting / on the primary either typed the
    // URL directly or arrived here from Clerk's default app-home redirect.
    // Bounce to /sign-in, which handles signed-in and signed-out states.
    if (isPrimaryHost()) {
      throw redirect({ to: '/sign-in' });
    }
    const data = await context.queryClient.ensureQueryData(
      storefrontByHostQuery(window.location.host),
    );
    // ordering_only restaurants keep their own marketing site and only use us
    // for ordering. Bypass the section-rendered home and drop straight into /menu.
    if (data.storefront.storefrontMode === 'ordering_only') {
      throw redirect({ to: '/menu' });
    }
    return data;
  },
  head: ({ loaderData }) => {
    const sf = (loaderData as { storefront?: { seoTitle?: string; seoDescription?: string } } | undefined)?.storefront;
    return {
      meta: [
        { title: sf?.seoTitle ?? 'Order Online' },
        ...(sf?.seoDescription ? [{ name: 'description', content: sf.seoDescription }] : []),
      ],
    };
  },
});

function StorefrontHome() {
  const { data } = useSuspenseQuery(storefrontByHostQuery(window.location.host));
  return <StorefrontView data={data} />;
}
