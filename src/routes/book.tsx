import { createFileRoute, redirect, Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTheme } from '#/lib/useTheme';
import { storefrontByHostQuery } from './__root';
import { ReservationFlow } from '#/components/storefront/ReservationFlow';
import { headingFontFamily } from '#/components/storefront/theme-utils';

/**
 * Standalone full-page reservation surface. Used for deep links (email
 * footers, Google business page) — mirrors how `/menu` provides a standalone
 * ordering surface alongside the in-place OrderDrawer on `/`. The actual
 * booking UI lives in <ReservationFlow>, which is also embedded inside
 * <ReservationDrawer> on the storefront home.
 */
export const Route = createFileRoute('/book')({
  component: BookPage,
  loader: async ({ context }) => {
    const data = await context.queryClient.ensureQueryData(
      storefrontByHostQuery(window.location.host),
    );
    if (!data.restaurant.acceptsReservations) {
      throw redirect({ to: '/' });
    }
    return data;
  },
  head: () => ({ meta: [{ title: 'Reserve a Table' }] }),
});

function BookPage() {
  const { data } = useSuspenseQuery(storefrontByHostQuery(window.location.host));
  const { storefront, restaurant } = data;
  useTheme(storefront.theme);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6">
        <Link to="/" className="text-sm text-[var(--color-muted)] hover:underline">
          ← Back to {restaurant.name}
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-[var(--color-primary)]" style={{ fontFamily: headingFontFamily(storefront.theme) }}>
          Reserve a Table
        </h1>
        <p className="text-sm text-[var(--color-muted)]">{restaurant.name}</p>
      </div>

      <ReservationFlow slug={restaurant.slug} restaurantName={restaurant.name} theme={storefront.theme} />
    </div>
  );
}
