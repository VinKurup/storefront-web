import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  checkout,
  formatPrice,
  cartKey,
  cartItemTotal,
  fetchShopperLoyalty,
  validateCoupon,
} from '#/lib/api';
import type { CouponQuoteResponse } from '#/lib/api';
import { useBridgeSession } from '#/lib/bridge-session';
import { buildPrimarySignInUrl } from '#/lib/host';
import { categoryAnchorId } from '#/lib/category-slug';
import type {
  IsOpenResult,
  MenuItem,
  CartItem,
  SelectedModifier,
  Restaurant,
  MenuCategory,
  PaymentMethod,
  StorefrontTheme,
} from '#/lib/api';
import { checkoutSchema, type CheckoutFormValues } from '#/lib/checkout-schema';
import { isCategoryAvailableNow } from '#/lib/menu-availability';
import { formatReopens } from './storefront/formatReopens';
import { headingFontFamily, primary, contrastText } from './storefront/theme-utils';
import { ModifierModal } from './ModifierModal';
import { PaymentStep } from './PaymentStep';

export interface OrderFlowProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
  /** Compact mode collapses the side-by-side cart into a vertical stack and uses a
   *  dropdown category filter. Used when OrderFlow is rendered inside a drawer
   *  where Tailwind's viewport-based `lg:` breakpoints can't be trusted. */
  compact?: boolean;
  /** When supplied and closed, the submit button is disabled and a banner explains why. */
  isOpenStatus?: IsOpenResult;
  /** Storefront theme — applied to headings so the order modal stays visually aligned with the storefront. */
  theme?: StorefrontTheme;
  /** Promo code from `/menu?promo=CODE` — prefilled into the coupon input and
   *  auto-applied once the cart has items. */
  pendingPromoCode?: string;
}

type CheckoutStep =
  | { kind: 'form' }
  | { kind: 'paying'; clientSecret: string; orderId: string; pointsToEarn: number }
  | { kind: 'done'; paymentMethod: PaymentMethod; pointsToEarn: number };

/** Tip selection: none, a percentage of subtotal, or an explicit custom amount. */

export function OrderFlow({ restaurant, categories, compact = false, isOpenStatus, theme, pendingPromoCode }: OrderFlowProps) {
  const themeHeadingFont = headingFontFamily(theme);
  const isClosed = isOpenStatus ? !isOpenStatus.isOpen : false;
  const closedReopens = isClosed ? formatReopens(isOpenStatus?.opensAt) : null;
  const { session, signOut } = useBridgeSession();
  const isSignedIn = !!session;

  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [step, setStep] = useState<CheckoutStep>({ kind: 'form' });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modifierItem, setModifierItem] = useState<MenuItem | null>(null);

  const acceptedMethods = restaurant.acceptedPaymentMethods ?? ['ONLINE', 'IN_STORE'];
  const defaultPaymentMethod: PaymentMethod = acceptedMethods.includes('ONLINE')
    ? 'ONLINE'
    : 'IN_STORE';

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    mode: 'onBlur',
    defaultValues: {
      paymentMethod: defaultPaymentMethod,
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      marketingOptIn: false,
    },
  });

  const paymentMethod = form.watch('paymentMethod');

  // Profile pre-fill from Clerk used to live here. With the bridge architecture
  // the tenant page can't read the user's Clerk profile directly — it would
  // need a separate /v1/shopper/me round-trip. Leave the form blank for now;
  // the backend still links the order to the signed-in shopper via the cookie.

  const handleAddItem = (item: MenuItem) => {
    if (item.modifierGroups.length > 0) {
      setModifierItem(item);
      return;
    }
    addToCart(item, []);
  };

  const addToCart = (item: MenuItem, selectedModifiers: SelectedModifier[]) => {
    const key = cartKey(item.id, selectedModifiers);
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === key);
      if (existing) {
        return prev.map((c) => (c.cartKey === key ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          cartKey: key,
          menuItemId: item.id,
          name: item.name,
          unitPriceInCents: item.priceInCents,
          qty: 1,
          modifiers: selectedModifiers,
        },
      ];
    });
  };

  const removeFromCart = (key: string) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === key);
      if (existing && existing.qty > 1) {
        return prev.map((c) => (c.cartKey === key ? { ...c, qty: c.qty - 1 } : c));
      }
      return prev.filter((c) => c.cartKey !== key);
    });
  };

  const subtotalCents = cart.reduce((sum, c) => sum + cartItemTotal(c), 0);
  // Rate is server-computed from the restaurant's province; the backend
  // recomputes authoritatively at checkout, so this is display-only.
  const taxCents = Math.round((subtotalCents * (restaurant.taxRatePercent ?? 0)) / 100);

  // Coupon state. `promoInput` is the raw text in the input box. `appliedPromo`
  // is the server-validated quote; only the latter affects totals. `promoError`
  // is the last validation failure (cleared on edit). Auto-applies on first
  // non-empty cart when `pendingPromoCode` was provided via `?promo=`.
  const [promoInput, setPromoInput] = useState(pendingPromoCode ?? '');
  const [appliedPromo, setAppliedPromo] = useState<CouponQuoteResponse | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [autoAppliedFor, setAutoAppliedFor] = useState<string | null>(null);

  const applyPromo = async (codeArg?: string) => {
    const code = (codeArg ?? promoInput).trim().toUpperCase();
    if (!code) {
      setPromoError('Enter a promo code');
      return;
    }
    if (cart.length === 0 || subtotalCents === 0) {
      setPromoError('Add items to your cart first');
      return;
    }
    setValidatingPromo(true);
    setPromoError(null);
    try {
      const quote = await validateCoupon({
        restaurantId: restaurant.id,
        code,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          quantity: c.qty,
          unitPriceInCents: c.unitPriceInCents,
        })),
        subtotalInCents: subtotalCents,
      });
      setAppliedPromo(quote);
      setPromoInput(quote.code);
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'Invalid promo code');
    } finally {
      setValidatingPromo(false);
    }
  };

  const removePromo = () => {
    setAppliedPromo(null);
    setPromoError(null);
    setPromoInput('');
    setAutoAppliedFor(null);
  };

  // Auto-apply the URL-provided promo once the cart has items. Guarded by
  // `autoAppliedFor` so we don't retry forever if it fails.
  useEffect(() => {
    if (!pendingPromoCode) return;
    if (appliedPromo || validatingPromo) return;
    if (cart.length === 0 || subtotalCents === 0) return;
    if (autoAppliedFor === pendingPromoCode) return;
    setAutoAppliedFor(pendingPromoCode);
    void applyPromo(pendingPromoCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPromoCode, cart, subtotalCents]);

  // Re-validate an applied promo if the cart changes (item-restricted /
  // BOGO discounts can recompute). If validation now fails, clear it.
  useEffect(() => {
    if (!appliedPromo) return;
    if (cart.length === 0 || subtotalCents === 0) {
      setAppliedPromo(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const quote = await validateCoupon({
          restaurantId: restaurant.id,
          code: appliedPromo.code,
          items: cart.map((c) => ({
            menuItemId: c.menuItemId,
            quantity: c.qty,
            unitPriceInCents: c.unitPriceInCents,
          })),
          subtotalInCents: subtotalCents,
        });
        if (!cancelled) setAppliedPromo(quote);
      } catch (err) {
        if (!cancelled) {
          setAppliedPromo(null);
          setPromoError(err instanceof Error ? err.message : 'Promo no longer applies');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, subtotalCents]);

  const discountCents = appliedPromo?.discountInCents ?? 0;

  // Tip — a kitchen tip for the pickup pilot (no driver yet), so it rides along
  // to the restaurant. Single input with a $/% unit toggle; tax is not charged on the tip.
  const [tipInput, setTipInput] = useState('');
  const [tipUnit, setTipUnit] = useState<'dollars' | 'percent'>('dollars');
  const tipCents = (() => {
    const n = parseFloat(tipInput);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return tipUnit === 'percent'
      ? Math.max(0, Math.round((subtotalCents * n) / 100))
      : Math.max(0, Math.round(n * 100));
  })();

  const totalCents = Math.max(0, subtotalCents + taxCents + tipCents - discountCents);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const loyaltyActive = restaurant.organization?.loyaltyProgram?.isActive ?? false;
  const pointsToEarn = loyaltyActive ? Math.floor(subtotalCents / 100) : 0;

  // Loyalty balance for the signed-in shopper at this restaurant's org. Null
  // = unknown (not signed in, fetch failed, or program off). Skip the fetch
  // entirely when the program isn't active — nothing to display.
  const [loyaltyBalance, setLoyaltyBalance] = useState<number | null>(null);
  useEffect(() => {
    if (!session || !loyaltyActive) {
      setLoyaltyBalance(null);
      return;
    }
    let cancelled = false;
    void fetchShopperLoyalty().then((rows) => {
      if (cancelled || !rows) return;
      const here = rows.find((r) => r.organizationId === session.organizationId);
      setLoyaltyBalance(here?.loyaltyPoints ?? 0);
    });
    return () => {
      cancelled = true;
    };
  }, [session, loyaltyActive]);

  const visibleCategories = categories
    .filter((c) => isCategoryAvailableNow(c, restaurant.timezone, now))
    .filter((c) => c.isOrderable);
  const filteredCategories = activeCategory
    ? visibleCategories.filter((c) => c.id === activeCategory)
    : visibleCategories;

  const onSubmit = form.handleSubmit(async (values) => {
    if (cart.length === 0) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const result = await checkout({
        restaurantId: restaurant.id,
        type: 'PICKUP',
        paymentMethod: values.paymentMethod,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
        customerPhone: values.customerPhone,
        marketingOptIn: values.marketingOptIn,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          name: c.name,
          quantity: c.qty,
          unitPriceInCents: c.unitPriceInCents,
          modifiers: c.modifiers.map((m) => ({
            modifierId: m.modifierId,
            name: m.name,
            priceInCents: m.priceInCents,
            quantity: m.quantity,
          })),
        })),
        subtotalInCents: subtotalCents,
        taxInCents: taxCents,
        tipInCents: tipCents,
        totalInCents: totalCents,
        couponCode: appliedPromo?.code,
      });

      if (result.paymentMethod === 'IN_STORE') {
        setStep({ kind: 'done', paymentMethod: 'IN_STORE', pointsToEarn });
        setCart([]);
      } else {
        setStep({
          kind: 'paying',
          clientSecret: result.clientSecret,
          orderId: result.orderId,
          pointsToEarn,
        });
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  });

  if (step.kind === 'done') {
    const email = form.getValues('customerEmail');
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <div className="mb-6 text-5xl">✓</div>
        <h1 className="mb-3 text-3xl font-bold text-[var(--color-primary)]" style={{ fontFamily: themeHeadingFont }}>Order placed</h1>
        <p className="mb-4 text-[var(--color-muted)]">
          {step.paymentMethod === 'ONLINE'
            ? "We've received your payment. We'll email "
            : "Pay when you pick up. We'll email "}
          <strong className="text-[var(--color-primary)]">{email}</strong> when your order is ready.
        </p>
        {isSignedIn && step.pointsToEarn > 0 && (
          <p className="mb-8 text-[var(--color-muted)]">
            You'll earn{' '}
            <strong className="text-[var(--color-primary)]">
              {step.pointsToEarn} point{step.pointsToEarn === 1 ? '' : 's'}
            </strong>{' '}
            when your order is ready.
          </p>
        )}
        {!(isSignedIn && step.pointsToEarn > 0) && <div className="mb-8" />}
        <button
          onClick={() => {
            setStep({ kind: 'form' });
            form.reset();
            setTipInput('');
          }}
          style={{ backgroundColor: primary(theme), color: contrastText(primary(theme)) }}
          className="rounded px-6 py-2.5 text-sm font-semibold transition hover:opacity-90"
        >
          Place another order
        </button>
      </div>
    );
  }

  const useDropdownFilter = compact || visibleCategories.length > 6;
  // Compact mode: drawer is full-screen on mobile (stack vertically) and ~768px
  // on desktop (side-by-side with a fixed-width cart column that won't get
  // squeezed by the unreliable `lg:` viewport breakpoint).
  const containerClass = compact
    ? 'grid gap-5 py-6 md:h-full md:min-h-0 md:gap-0 md:py-0 md:grid-cols-[1fr_18rem]'
    : 'grid gap-8 py-10 lg:grid-cols-3';
  const itemsColClass = compact
    ? 'min-w-0 md:min-h-0 md:overflow-y-auto md:py-6 md:pr-4'
    : 'lg:col-span-2';
  const cartColClass = compact
    ? 'md:min-h-0 md:overflow-y-auto md:py-6 md:pl-4'
    : 'lg:col-span-1';
  const cartInnerClass = compact
    ? 'rounded-lg border border-[var(--color-border)] bg-white p-5'
    : 'sticky top-20 rounded-lg border border-[var(--color-border)] bg-white p-5';

  return (
    <>
      <div className={containerClass}>
        <div className={itemsColClass}>
          {visibleCategories.length > 1 && useDropdownFilter && (
            <div className="mb-6 flex items-center gap-3">
              <label className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Browse
              </label>
              <select
                value={activeCategory ?? ''}
                onChange={(e) => setActiveCategory(e.target.value || null)}
                className="flex-1 rounded border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-primary)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              >
                <option value="">All categories</option>
                {visibleCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {visibleCategories.length > 1 && !useDropdownFilter && (
            <div className="mb-6 flex flex-wrap gap-2">
              <button
                onClick={() => setActiveCategory(null)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  !activeCategory
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                }`}
              >
                All
              </button>
              {visibleCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    activeCategory === cat.id
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {filteredCategories.length === 0 ? (
            <p className="py-10 text-center text-[var(--color-muted)]">No menu items available.</p>
          ) : (
            filteredCategories.map((cat) => (
              <div key={cat.id} id={categoryAnchorId(cat.name)} className="mb-8 scroll-mt-24">
                <h2 className="mb-1 text-xl font-bold text-[var(--color-primary)]" style={{ fontFamily: themeHeadingFont }}>{cat.name}</h2>
                {cat.description && <p className="mb-4 text-sm text-[var(--color-muted)]">{cat.description}</p>}
                <div className="space-y-3">
                  {cat.items.map(({ item }) => {
                    const isOutOfStock = item.status === 'OUT_OF_STOCK';
                    return (
                      <div
                        key={item.id}
                        className={`flex items-start justify-between rounded-lg border border-[var(--color-border)] bg-white p-4 transition ${isOutOfStock ? 'opacity-60' : 'hover:border-gray-300'}`}
                      >
                        <div className="flex flex-1 gap-4">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-20 w-20 shrink-0 rounded-lg object-cover"
                            />
                          )}
                          <div className="flex-1 pr-4">
                            <h3 className="font-semibold text-[var(--color-primary)]">{item.name}</h3>
                            {item.description && (
                              <p className="mt-0.5 text-sm text-[var(--color-muted)] line-clamp-2">{item.description}</p>
                            )}
                            <div className="mt-2 flex items-center gap-2">
                              <span className="font-semibold text-[var(--color-primary)]">
                                {formatPrice(item.priceInCents)}
                              </span>
                              {item.compareAtPriceInCents && (
                                <span className="text-sm text-[var(--color-muted)] line-through">
                                  {formatPrice(item.compareAtPriceInCents)}
                                </span>
                              )}
                              {isOutOfStock && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-600">
                                  Sold out
                                </span>
                              )}
                            </div>
                            {item.tags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {item.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded bg-[var(--color-surface)] px-2 py-0.5 text-xs text-[var(--color-muted)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleAddItem(item)}
                          disabled={isOutOfStock}
                          className="mt-1 shrink-0 rounded border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isOutOfStock ? 'Sold out' : 'Add'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className={cartColClass}>
          <div className={cartInnerClass}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--color-primary)]" style={{ fontFamily: themeHeadingFont }}>Your Order</h2>
              {isSignedIn ? (
                <div className="flex items-center gap-3">
                  {loyaltyActive && loyaltyBalance !== null && (
                    <span className="text-xs font-semibold text-[var(--color-muted)]">
                      Balance: <span className="text-[var(--color-primary)]">{loyaltyBalance} pts</span>
                    </span>
                  )}
                  <button
                    onClick={() => void signOut()}
                    className="text-xs font-semibold text-[var(--color-primary)] underline-offset-2 hover:underline"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <a
                  href={buildPrimarySignInUrl()}
                  style={{ backgroundColor: primary(theme), color: contrastText(primary(theme)) }}
                  className="rounded px-3 py-1.5 text-xs font-semibold transition hover:opacity-90"
                >
                  Sign in
                </a>
              )}
            </div>
            <p className="mb-4 rounded bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
              Pickup at <strong className="text-[var(--color-primary)]">{restaurant.name}</strong>
              {restaurant.address && <> — {restaurant.address}</>}
            </p>
            {!isSignedIn && pointsToEarn > 0 && (
              <p className="mb-4 rounded bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
                <a href={buildPrimarySignInUrl()} className="font-semibold text-[var(--color-primary)] underline-offset-2 hover:underline">
                  Sign in
                </a>{' '}
                to earn{' '}
                <strong className="text-[var(--color-primary)]">
                  {pointsToEarn} point{pointsToEarn === 1 ? '' : 's'}
                </strong>{' '}
                on this order.
              </p>
            )}
            {isSignedIn && pointsToEarn > 0 && (
              <p className="mb-4 rounded bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
                You'll earn{' '}
                <strong className="text-[var(--color-primary)]">
                  {pointsToEarn} point{pointsToEarn === 1 ? '' : 's'}
                </strong>{' '}
                on this order.
              </p>
            )}

            {cart.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)]">Your cart is empty.</p>
            ) : (
              <>
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div key={item.cartKey} className="text-sm">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-medium text-[var(--color-primary)]">{item.qty}x</span>{' '}
                          <span className="text-[var(--color-primary)]">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--color-primary)]">{formatPrice(cartItemTotal(item))}</span>
                          {step.kind === 'form' && (
                            <button
                              onClick={() => removeFromCart(item.cartKey)}
                              className="text-gray-400 hover:text-red-500"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                      {item.modifiers.length > 0 && (
                        <div className="mt-0.5 pl-6 text-xs text-[var(--color-muted)]">
                          {item.modifiers.map((m) => (
                            <div key={m.modifierId}>
                              {m.name}
                              {m.priceInCents > 0 && ` +${formatPrice(m.priceInCents)}`}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <CouponField
                  promoInput={promoInput}
                  appliedPromo={appliedPromo}
                  promoError={promoError}
                  validating={validatingPromo}
                  disabled={step.kind !== 'form'}
                  onChange={(v) => {
                    setPromoInput(v);
                    if (promoError) setPromoError(null);
                  }}
                  onApply={() => void applyPromo()}
                  onRemove={removePromo}
                />

                <TipSelector
                  tipInput={tipInput}
                  tipUnit={tipUnit}
                  tipCents={tipCents}
                  disabled={step.kind !== 'form'}
                  onInputChange={setTipInput}
                  onUnitChange={setTipUnit}
                />

                <div className="mt-4 space-y-1 border-t border-[var(--color-border)] pt-3 text-sm">
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Subtotal</span>
                    <span>{formatPrice(subtotalCents)}</span>
                  </div>
                  {discountCents > 0 && appliedPromo && (
                    <div className="flex justify-between text-green-700">
                      <span>Promo ({appliedPromo.code})</span>
                      <span>–{formatPrice(discountCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Tax</span>
                    <span>{formatPrice(taxCents)}</span>
                  </div>
                  {tipCents > 0 && (
                    <div className="flex justify-between text-[var(--color-muted)]">
                      <span>Tip</span>
                      <span>{formatPrice(tipCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-[var(--color-primary)]">
                    <span>Total</span>
                    <span>{formatPrice(totalCents)}</span>
                  </div>
                </div>

                <div className="mt-5">
                  {step.kind === 'paying' ? (
                    <PaymentStep
                      clientSecret={step.clientSecret}
                      totalInCents={totalCents}
                      onSuccess={() => {
                        setStep({ kind: 'done', paymentMethod: 'ONLINE', pointsToEarn: step.pointsToEarn });
                        setCart([]);
                      }}
                      onBack={() => setStep({ kind: 'form' })}
                    />
                  ) : (
                    <CheckoutForm
                      form={form}
                      acceptedMethods={acceptedMethods}
                      paymentMethod={paymentMethod}
                      submitting={submitting}
                      submitError={submitError}
                      totalCents={totalCents}
                      onSubmit={onSubmit}
                      isClosed={isClosed}
                      closedReason={isOpenStatus?.reason}
                      closedReopens={closedReopens}
                      restaurantName={restaurant.name}
                      theme={theme}
                    />
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {modifierItem && (
        <ModifierModal
          item={modifierItem}
          onAdd={(modifiers) => {
            addToCart(modifierItem, modifiers);
            setModifierItem(null);
          }}
          onClose={() => setModifierItem(null)}
          theme={theme}
        />
      )}
    </>
  );
}

interface CheckoutFormProps {
  form: ReturnType<typeof useForm<CheckoutFormValues>>;
  acceptedMethods: PaymentMethod[];
  paymentMethod: PaymentMethod;
  submitting: boolean;
  submitError: string | null;
  totalCents: number;
  onSubmit: (e?: React.BaseSyntheticEvent) => void;
  isClosed: boolean;
  closedReason?: string;
  closedReopens: string | null;
  restaurantName: string;
  theme?: StorefrontTheme;
}

function CheckoutForm({
  form,
  acceptedMethods,
  paymentMethod,
  submitting,
  submitError,
  totalCents,
  onSubmit,
  isClosed,
  closedReason,
  closedReopens,
  restaurantName,
  theme,
}: CheckoutFormProps) {
  const { register, formState: { errors } } = form;
  const inputClass =
    'w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]';
  const errorClass = 'mt-0.5 text-xs text-red-500';

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <div>
        <input
          type="text"
          placeholder="Your name"
          autoComplete="name"
          {...register('customerName')}
          className={inputClass}
        />
        {errors.customerName && <p className={errorClass}>{errors.customerName.message}</p>}
      </div>

      <div>
        <input
          type="email"
          placeholder="Email"
          autoComplete="email"
          {...register('customerEmail')}
          className={inputClass}
        />
        {errors.customerEmail && <p className={errorClass}>{errors.customerEmail.message}</p>}
      </div>

      <div>
        <input
          type="tel"
          placeholder="Phone number"
          autoComplete="tel"
          {...register('customerPhone')}
          className={inputClass}
        />
        {errors.customerPhone && <p className={errorClass}>{errors.customerPhone.message}</p>}
      </div>

      {acceptedMethods.length > 1 && (
        <fieldset className="rounded border border-[var(--color-border)] p-3">
          <legend className="px-1 text-xs font-semibold text-[var(--color-muted)]">Payment</legend>
          <div className="space-y-1.5">
            {acceptedMethods.includes('ONLINE') && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--color-primary)]">
                <input type="radio" value="ONLINE" {...register('paymentMethod')} />
                Pay online now
              </label>
            )}
            {acceptedMethods.includes('IN_STORE') && (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--color-primary)]">
                <input type="radio" value="IN_STORE" {...register('paymentMethod')} />
                Pay in-store at pickup
              </label>
            )}
          </div>
        </fieldset>
      )}

      <label className="flex cursor-pointer items-start gap-2 text-xs text-[var(--color-muted)]">
        <input
          type="checkbox"
          {...register('marketingOptIn')}
          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
        />
        <span>Email me deals and updates from {restaurantName}.</span>
      </label>

      {submitError && <p className="text-sm text-red-500">{submitError}</p>}

      {isClosed && (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">We're closed right now.</p>
          <p className="mt-0.5 text-xs">
            {closedReason ? `${closedReason}. ` : ''}
            {closedReopens ? `We reopen ${closedReopens}.` : 'Check back during our normal hours.'}
          </p>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || isClosed}
        style={{ backgroundColor: primary(theme), color: contrastText(primary(theme)) }}
        className="w-full rounded py-3 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
      >
        {isClosed
          ? 'Closed — orders unavailable'
          : submitting
            ? 'Working…'
            : paymentMethod === 'ONLINE'
              ? `Continue to payment — ${formatPrice(totalCents)}`
              : `Place order — ${formatPrice(totalCents)}`}
      </button>
    </form>
  );
}

interface TipSelectorProps {
  tipInput: string;
  tipUnit: 'dollars' | 'percent';
  tipCents: number;
  disabled: boolean;
  onInputChange: (value: string) => void;
  onUnitChange: (unit: 'dollars' | 'percent') => void;
}

function TipSelector({ tipInput, tipUnit, tipCents, disabled, onInputChange, onUnitChange }: TipSelectorProps) {
  const toggleBtn = (active: boolean) =>
    `px-2.5 py-1.5 text-sm font-semibold transition disabled:opacity-50 ${
      active
        ? 'bg-[var(--color-primary)] text-white'
        : 'bg-white text-[var(--color-primary)] hover:bg-[var(--color-surface)]'
    }`;
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
        Tip <span className="font-normal normal-case">(optional)</span>
      </p>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min="0"
          step={tipUnit === 'percent' ? '1' : '0.01'}
          inputMode="decimal"
          placeholder={tipUnit === 'percent' ? '0' : '0.00'}
          value={tipInput}
          disabled={disabled}
          onChange={(e) => onInputChange(e.target.value)}
          className="w-24 rounded border border-[var(--color-border)] px-2 py-1.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />
        <div className="inline-flex overflow-hidden rounded border border-[var(--color-border)]">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onUnitChange('dollars')}
            className={toggleBtn(tipUnit === 'dollars')}
            aria-pressed={tipUnit === 'dollars'}
          >
            $
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onUnitChange('percent')}
            className={toggleBtn(tipUnit === 'percent')}
            aria-pressed={tipUnit === 'percent'}
          >
            %
          </button>
        </div>
        {tipCents > 0 && <span className="text-xs text-[var(--color-muted)]">{formatPrice(tipCents)} tip</span>}
      </div>
    </div>
  );
}

interface CouponFieldProps {
  promoInput: string;
  appliedPromo: CouponQuoteResponse | null;
  promoError: string | null;
  validating: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onApply: () => void;
  onRemove: () => void;
}

function CouponField({
  promoInput,
  appliedPromo,
  promoError,
  validating,
  disabled,
  onChange,
  onApply,
  onRemove,
}: CouponFieldProps) {
  if (appliedPromo) {
    return (
      <div className="mt-4 flex items-center justify-between rounded border border-green-200 bg-green-50 px-3 py-2 text-sm">
        <div>
          <span className="font-semibold text-green-800">{appliedPromo.code}</span>
          <span className="ml-2 text-green-700">{appliedPromo.summary}</span>
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs font-semibold text-green-800 underline-offset-2 hover:underline"
          >
            Remove
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="mt-4">
      <div className="flex items-stretch gap-2">
        <input
          type="text"
          placeholder="Promo code"
          value={promoInput}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled || validating}
          autoCapitalize="characters"
          spellCheck={false}
          className="min-w-0 flex-1 rounded border border-[var(--color-border)] px-3 py-2 text-sm uppercase focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />
        <button
          type="button"
          onClick={onApply}
          disabled={disabled || validating || !promoInput.trim()}
          className="rounded border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
        >
          {validating ? '…' : 'Apply'}
        </button>
      </div>
      {promoError && <p className="mt-1 text-xs text-red-500">{promoError}</p>}
    </div>
  );
}
