import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTheme } from '#/lib/useTheme';
import { useRestaurantIsOpen } from '#/lib/useRestaurantIsOpen';
import { MenuAndCart } from '#/components/MenuAndCart';
import { headingFontFamily } from '#/components/storefront/theme-utils';
import { storefrontByHostQuery } from './__root';

/**
 * Standalone ordering surface. Linked to from a restaurant's existing marketing
 * site as their "Order Online" CTA — used by tenants in `ordering_only` mode
 * (or any tenant who wants a dedicated /menu deep link).
 */
export const Route = createFileRoute('/menu')({
  component: MenuPage,
  head: ({ loaderData }) => {
    const sf = (loaderData as { storefront?: { seoTitle?: string } } | undefined)?.storefront;
    return { meta: [{ title: sf?.seoTitle ? `Order — ${sf.seoTitle}` : 'Order Online' }] };
  },
});

function MenuPage() {
  const { data } = useSuspenseQuery(storefrontByHostQuery(window.location.host));
  const { storefront, restaurant, menu } = data;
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
      <MenuAndCart restaurant={restaurant} categories={menu} isOpenStatus={isOpenStatus} theme={storefront.theme} />
    </div>
  );
}
