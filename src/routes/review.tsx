import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { useTheme } from '#/lib/useTheme';
import { useBridgeSession } from '#/lib/bridge-session';
import { buildPrimarySignInUrl } from '#/lib/host';
import { ReviewForm } from '#/components/ReviewForm';
import type { ReviewFormValues } from '#/components/ReviewForm';
import { fetchEligibleOrders, resolveReviewToken, submitReview } from '#/lib/reviews-api';
import { storefrontByHostQuery } from './__root';

const reviewSearchSchema = z.object({
  order: z.string().optional(),
  t: z.string().optional(),
});

/**
 * Standalone review surface. A signed-in shopper picks one of the orders they
 * placed and submits a star + text review. Auth uses the existing bridge
 * session; signed-out shoppers are handed off to the primary host to sign in
 * and bounced back to `/review`.
 */
export const Route = createFileRoute('/review')({
  component: ReviewPage,
  validateSearch: reviewSearchSchema,
});

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      {children}
    </div>
  );
}

function ReviewPage() {
  const { session, loading } = useBridgeSession();
  // useQuery (not useSuspenseQuery): the root loader normally fills this cache,
  // but reading it without Suspense means a missing entry renders a fallback
  // rather than throwing outside a boundary.
  const { data: storefront } = useQuery(storefrontByHostQuery(window.location.host));
  useTheme(storefront?.storefront.theme);

  const restaurantName = storefront?.restaurant.name ?? 'this restaurant';
  const primaryColor = storefront?.storefront.theme?.primaryColor;

  if (loading) {
    return <Centered><p className="text-[var(--color-muted)]">Loading…</p></Centered>;
  }

  if (!session) {
    return (
      <Centered>
        <h1
          className="text-2xl font-bold text-[var(--color-primary)]"
          style={{ color: primaryColor }}
        >
          Sign in to leave a review
        </h1>
        <a
          href={buildPrimarySignInUrl()}
          className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: primaryColor ?? '#1A1A1A' }}
        >
          Sign in
        </a>
      </Centered>
    );
  }

  return (
    <SignedInReview
      shopperId={session.shopperId}
      restaurantName={restaurantName}
      primaryColor={primaryColor}
    />
  );
}

function SignedInReview({
  shopperId,
  restaurantName,
  primaryColor,
}: {
  shopperId: string;
  restaurantName: string;
  primaryColor?: string;
}) {
  const { order: orderParam, t } = Route.useSearch();

  const eligibleQuery = useQuery({
    queryKey: ['reviews', 'eligible-orders', shopperId],
    queryFn: fetchEligibleOrders,
  });

  // Resolve the receipt token (if present) to an orderId. It's only a hint:
  // we re-check ownership against the eligible list below, and a null/foreign
  // result simply falls through to the default with no error shown.
  const { data: tokenOrderId } = useQuery({
    queryKey: ['reviews', 'resolve-token', t],
    queryFn: () => resolveReviewToken(t!),
    enabled: !!t,
  });

  const mutation = useMutation({ mutationFn: submitReview });

  const orders = eligibleQuery.data ?? [];
  // Precedence: order search param (if eligible) → resolved token (if eligible)
  // → newest eligible order.
  const initialOrderId =
    orderParam && orders.some((o) => o.orderId === orderParam)
      ? orderParam
      : tokenOrderId && orders.some((o) => o.orderId === tokenOrderId)
        ? tokenOrderId
        : orders[0]?.orderId;
  const [selectedOrderId, setSelectedOrderId] = useState<string | undefined>(undefined);
  const activeOrderId = selectedOrderId ?? initialOrderId;

  if (mutation.isSuccess) {
    return (
      <Centered>
        <h1
          className="text-2xl font-bold text-[var(--color-primary)]"
          style={{ color: primaryColor }}
        >
          Thanks for your review!
        </h1>
        <p className="text-[var(--color-muted)]">
          If {restaurantName} runs a reward for reviews, it's ready for your next order.
        </p>
        <a
          href="/menu"
          className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: primaryColor ?? '#1A1A1A' }}
        >
          Back to the menu
        </a>
      </Centered>
    );
  }

  if (eligibleQuery.isLoading) {
    return <Centered><p className="text-[var(--color-muted)]">Loading your orders…</p></Centered>;
  }

  if (eligibleQuery.isError) {
    return (
      <Centered>
        <p className="text-[var(--color-muted)]">
          We couldn't load your orders. Please try again.
        </p>
      </Centered>
    );
  }

  if (orders.length === 0) {
    return (
      <Centered>
        <h1
          className="text-2xl font-bold text-[var(--color-primary)]"
          style={{ color: primaryColor }}
        >
          Nothing to review yet
        </h1>
        <p className="text-[var(--color-muted)]">
          Once you've placed an order with {restaurantName}, you can leave a review here.
        </p>
      </Centered>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1
        className="mb-6 text-2xl font-bold text-[var(--color-primary)]"
        style={{ color: primaryColor }}
      >
        Review your order from {restaurantName}
      </h1>

      {orders.length > 1 && (
        <label className="mb-4 block text-sm">
          <span className="mb-1 block font-semibold">Which order?</span>
          <select
            value={activeOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] p-2.5 text-sm focus:border-current focus:outline-none"
          >
            {orders.map((o) => (
              <option key={o.orderId} value={o.orderId}>
                Order #{o.orderNumber}
              </option>
            ))}
          </select>
        </label>
      )}

      <ReviewForm
        primaryColor={primaryColor}
        submitting={mutation.isPending}
        onSubmit={(values: ReviewFormValues) => {
          if (!activeOrderId) return;
          mutation.mutate({
            orderId: activeOrderId,
            rating: values.rating,
            text: values.text,
          });
        }}
      />

      {mutation.isError && (
        <p className="mt-4 text-sm text-red-600">{mutation.error.message}</p>
      )}
    </div>
  );
}
