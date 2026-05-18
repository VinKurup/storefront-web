import { useState } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTheme } from '#/lib/useTheme';
import { useRestaurantIsOpen } from '#/lib/useRestaurantIsOpen';
import { SectionRenderer } from '#/components/storefront/SectionRenderer';
import { StorefrontHeader } from '#/components/storefront/StorefrontHeader';
import { StorefrontFooter } from '#/components/storefront/StorefrontFooter';
import { OrderDrawer } from '#/components/storefront/OrderDrawer';
import { ReservationDrawer } from '#/components/storefront/ReservationDrawer';
import { MenuAndCart } from '#/components/MenuAndCart';
import { headingFontFamily } from '#/components/storefront/theme-utils';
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
  const { storefront, restaurant, menu } = data;
  useTheme(storefront.theme);

  const isOpenStatus = useRestaurantIsOpen(restaurant.id);
  const isClosed = isOpenStatus ? !isOpenStatus.isOpen : false;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reservationDrawerOpen, setReservationDrawerOpen] = useState(false);
  // Defense in depth: even if a stale child invokes onOrderClick, drop the
  // call when the restaurant isn't currently accepting orders.
  const handleOrderClick = () => {
    if (isClosed) return;
    setDrawerOpen(true);
  };
  const handleReserveClick = () => setReservationDrawerOpen(true);

  const sections = storefront.sections;

  if (sections?.length) {
    return (
      <div
        style={{
          backgroundColor: storefront.theme?.backgroundColor ?? '#FAFAFA',
          fontFamily: storefront.theme?.bodyFont
            ? `"${storefront.theme.bodyFont}", var(--font-sans)`
            : undefined,
        }}
      >
        {storefront.header && (
          <StorefrontHeader header={storefront.header} theme={storefront.theme} restaurant={restaurant} />
        )}
        <SectionRenderer
          sections={sections}
          theme={storefront.theme}
          restaurant={restaurant}
          categories={menu}
          onOrderClick={handleOrderClick}
          onReserveClick={handleReserveClick}
          isOpenStatus={isOpenStatus}
        />
        {storefront.footer && (
          <StorefrontFooter footer={storefront.footer} theme={storefront.theme} restaurant={restaurant} />
        )}
        <OrderDrawer
          open={drawerOpen && !isClosed}
          onClose={() => setDrawerOpen(false)}
          restaurant={restaurant}
          categories={menu}
          isOpenStatus={isOpenStatus}
          theme={storefront.theme}
        />
        <ReservationDrawer
          open={reservationDrawerOpen}
          onClose={() => setReservationDrawerOpen(false)}
          restaurant={restaurant}
          theme={storefront.theme}
        />
        {menu?.length > 0 && !isClosed && (
          <button
            onClick={handleOrderClick}
            className="fixed bottom-6 right-6 z-40 rounded-full bg-[var(--color-primary)] px-5 py-3 text-sm font-medium text-white shadow-lg hover:opacity-90"
          >
            Order online
          </button>
        )}
        {restaurant.acceptsReservations && (
          <button
            onClick={handleReserveClick}
            className="fixed bottom-6 left-6 z-40 rounded-full bg-[var(--color-primary)] px-5 py-3 text-sm font-medium text-white shadow-lg hover:opacity-90"
          >
            Reserve a table
          </button>
        )}
      </div>
    );
  }

  // Fallback when the storefront has no sections configured: render header + menu.
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="mb-1 text-3xl font-bold text-[var(--color-primary)]" style={{ fontFamily: headingFontFamily(storefront.theme) }}>{restaurant.name}</h1>
          <p className="text-[var(--color-muted)]">
            {restaurant.address}, {restaurant.city}
          </p>
        </div>
        {restaurant.acceptsReservations && (
          <button
            onClick={handleReserveClick}
            className="rounded-lg border border-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white"
          >
            Reserve a table →
          </button>
        )}
      </div>
      <MenuAndCart restaurant={restaurant} categories={menu} isOpenStatus={isOpenStatus} theme={storefront.theme} />
      <ReservationDrawer
        open={reservationDrawerOpen}
        onClose={() => setReservationDrawerOpen(false)}
        restaurant={restaurant}
      />
    </div>
  );
}
