import { useState } from 'react';
import type { StorefrontResponse } from '#/lib/api';
import { useTheme } from '#/lib/useTheme';
import { applyStock } from '#/lib/stock';
import { useRestaurantIsOpen } from '#/lib/useRestaurantIsOpen';
import { SectionRenderer } from './SectionRenderer';
import { StorefrontHeader } from './StorefrontHeader';
import { StorefrontFooter } from './StorefrontFooter';
import { OrderDrawer } from './OrderDrawer';
import { ReservationDrawer } from './ReservationDrawer';
import { MenuAndCart } from '#/components/MenuAndCart';
import { headingFontFamily, bodyFontFamily } from './theme-utils';

interface StorefrontViewProps {
  data: StorefrontResponse;
  /**
   * Preview mode disables outbound flows that don't make sense in a draft
   * iframe (placing real orders, taking reservations). The visual layout is
   * identical to the live page.
   */
  previewMode?: boolean;
}

/**
 * Shared customer-facing storefront render. Used by both the public home
 * route (/) and the operator preview iframe (/preview). Same components,
 * same theming, same layout — the only difference is where the data comes
 * from (host lookup vs token-gated draft).
 */
export function StorefrontView({ data, previewMode = false }: StorefrontViewProps) {
  const { storefront, restaurant } = data;
  useTheme(storefront.theme);

  const isOpenStatus = useRestaurantIsOpen(restaurant.id);
  const menu = applyStock(data.menu, isOpenStatus?.outOfStock);
  const isClosed = isOpenStatus ? !isOpenStatus.isOpen : false;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reservationDrawerOpen, setReservationDrawerOpen] = useState(false);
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
          fontFamily: bodyFontFamily(storefront.theme),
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
        {!previewMode && (
          <OrderDrawer
            open={drawerOpen && !isClosed}
            onClose={() => setDrawerOpen(false)}
            restaurant={restaurant}
            categories={menu}
            isOpenStatus={isOpenStatus}
            theme={storefront.theme}
          />
        )}
        {!previewMode && (
          <ReservationDrawer
            open={reservationDrawerOpen}
            onClose={() => setReservationDrawerOpen(false)}
            restaurant={restaurant}
            theme={storefront.theme}
          />
        )}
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
          <h1
            className="mb-1 text-3xl font-bold text-[var(--color-primary)]"
            style={{ fontFamily: headingFontFamily(storefront.theme) }}
          >
            {restaurant.name}
          </h1>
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
      {!previewMode && (
        <ReservationDrawer
          open={reservationDrawerOpen}
          onClose={() => setReservationDrawerOpen(false)}
          restaurant={restaurant}
        />
      )}
    </div>
  );
}
