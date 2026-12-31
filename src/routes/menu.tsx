import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useTheme } from '#/lib/useTheme';
import { applyStock } from '#/lib/stock';
import { useRestaurantIsOpen } from '#/lib/useRestaurantIsOpen';
import { MenuAndCart } from '#/components/MenuAndCart';
import { headingFontFamily } from '#/components/storefront/theme-utils';
import { storefrontByHostQuery } from './__root';

const menuSearchSchema = z.object({
  promo: z.string().trim().toUpperCase().optional(),
});

/**
 * Standalone ordering surface. Linked to from a restaurant's existing marketing
 * site as their "Order Online" CTA — used by tenants in `ordering_only` mode
 * (or any tenant who wants a dedicated /menu deep link).
 *
 * Accepts `?promo=CODE` to prefill a coupon code into the cart (e.g. from
 * carousel slides). The user still sees the discount applied before paying.
 */
export const Route = createFileRoute('/menu')({
  component: MenuPage,
  validateSearch: menuSearchSchema,
  head: ({ loaderData }) => {
    const sf = (loaderData as { storefront?: { seoTitle?: string } } | undefined)?.storefront;
    return { meta: [{ title: sf?.seoTitle ? `Order — ${sf.seoTitle}` : 'Order Online' }] };
  },
});

function MenuPage() {
  const { data } = useSuspenseQuery(storefrontByHostQuery(window.location.host));
  const { storefront, restaurant, menu } = data;
  const { promo } = Route.useSearch();
  useTheme(storefront.theme);
  const isOpenStatus = useRestaurantIsOpen(restaurant.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8">
        <h1 className="mb-1 text-3xl font-bold text-[var(--color-primary)]" style={{ fontFamily: headingFontFamily(storefront.theme) }}>{restaurant.name}</h1>
        <p className="text-[var(--color-muted)]">
          {restaurant.address}, {restaurant.city}
        </p>
      </div>
      <MenuAndCart restaurant={restaurant} categories={applyStock(menu, isOpenStatus?.outOfStock)} isOpenStatus={isOpenStatus} theme={storefront.theme} pendingPromoCode={promo} />
    </div>
  );
}
