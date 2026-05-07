import { createFileRoute, redirect } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTheme } from '#/lib/useTheme';
import { SectionRenderer } from '#/components/storefront/SectionRenderer';
import { MenuAndCart } from '#/components/MenuAndCart';
import { storefrontByHostQuery } from './__root';

export const Route = createFileRoute('/')({
  component: StorefrontHome,
  loader: async ({ context }) => {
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
        <SectionRenderer
          sections={sections}
          theme={storefront.theme}
          restaurant={restaurant}
          categories={menu}
          menuContent={
            <div className="mx-auto max-w-6xl px-4" data-section="menu">
              <MenuAndCart restaurant={restaurant} categories={menu} />
            </div>
          }
        />
      </div>
    );
  }

  // Fallback when the storefront has no sections configured: render header + menu.
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8">
        <h1 className="mb-1 font-serif text-3xl font-bold text-[var(--color-primary)]">{restaurant.name}</h1>
        <p className="text-[var(--color-muted)]">
          {restaurant.address}, {restaurant.city}
        </p>
      </div>
      <MenuAndCart restaurant={restaurant} categories={menu} />
    </div>
  );
}
