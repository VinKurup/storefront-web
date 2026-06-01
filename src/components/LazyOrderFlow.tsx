import { lazy, Suspense } from 'react';
import type { OrderFlowProps } from './OrderFlow';

/**
 * Code-split entry point for the order/checkout flow. OrderFlow pulls in the
 * Stripe SDK (+ react-hook-form, zod, the payment step), none of which a visitor
 * needs until they actually start an order. Loading it lazily keeps that weight
 * out of the initial storefront bundle — it's fetched the moment the order
 * drawer opens (or the /menu route mounts).
 */
const OrderFlow = lazy(() =>
  import('./OrderFlow').then((m) => ({ default: m.OrderFlow })),
);

function OrderFlowFallback() {
  return (
    <div className="flex items-center justify-center py-16 text-sm text-[var(--color-muted)]">
      Loading…
    </div>
  );
}

export function LazyOrderFlow(props: OrderFlowProps) {
  return (
    <Suspense fallback={<OrderFlowFallback />}>
      <OrderFlow {...props} />
    </Suspense>
  );
}
