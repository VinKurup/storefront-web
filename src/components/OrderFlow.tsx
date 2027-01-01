import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  checkout,
  formatPrice,
  cartKey,
  cartItemTotal,
  fetchShopperLoyalty,
  fetchShopperProfile,
  fetchShopperLoyaltyRewards,
  validateCoupon,
} from '#/lib/api';
import type { CouponQuoteResponse, ShopperProfile, RedeemableReward } from '#/lib/api';
import { useBridgeSession } from '#/lib/bridge-session';
import { useMediaQuery } from '#/lib/useMediaQuery';
import { buildPrimarySignInUrl } from '#/lib/host';
import { categoryAnchorId } from '#/lib/category-slug';
import { computeTaxInCents, taxesForDish } from '#/lib/tax';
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
import { buildPickupSlots, ASAP_PICKUP_MINUTES, type PickupSlot } from '#/lib/pickup-slots';
import { PaymentStep } from './PaymentStep';

/**
 * Idempotency key for a checkout attempt. `crypto.randomUUID` only exists in a
 * secure context (HTTPS/localhost); a storefront served over plain HTTP — e.g. a
 * custom domain not yet forcing HTTPS — has `crypto` but not `randomUUID`, so
 * calling it throws and kills the order submit. Fall back when it's missing.
 */
function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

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
  const closedReopens = isClosed ? formatReopens(isOpenStatus?.opensAt, restaurant.timezone) : null;
  const { session, loading: sessionLoading, signOut } = useBridgeSession();
  const isSignedIn = !!session;
  const isGuest = !sessionLoading && !session;

  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [step, setStep] = useState<CheckoutStep>({ kind: 'form' });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const clientRequestIdRef = useRef<string | null>(null);
  const [modifierItem, setModifierItem] = useState<MenuItem | null>(null);
  // Mobile-only: the cart lives in a bottom sheet that can be opened anytime
  // while scrolling, instead of stacking below the menu. See `useBottomSheet`.
  const [sheetOpen, setSheetOpen] = useState(false);

  const acceptedMethods: PaymentMethod[] = restaurant.posEnabled
    ? ['IN_STORE']
    : (restaurant.acceptedPaymentMethods ?? ['ONLINE', 'IN_STORE']);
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
      notes: '',
      pickupTime: 'ASAP',
    },
  });

  const paymentMethod = form.watch('paymentMethod');

  // The signed-in shopper's Clerk profile (bridge-authed). Drives the "Signed
  // in as …" identity in the cart header and pre-fills checkout. Null = not
  // signed in or fetch failed. Pre-fill only touches fields the shopper hasn't
  // edited, so it never clobbers manual input.
  const [shopperProfile, setShopperProfile] = useState<ShopperProfile | null>(null);
  useEffect(() => {
    if (!session) {
      setShopperProfile(null);
      return;
    }
    let cancelled = false;
    void fetchShopperProfile().then((profile) => {
      if (cancelled || !profile) return;
      setShopperProfile(profile);
      const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ');
      if (fullName && !form.getValues('customerName')) {
        form.setValue('customerName', fullName);
      }
      if (profile.email && !form.getValues('customerEmail')) {
        form.setValue('customerEmail', profile.email);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session, form]);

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
          taxes: taxesForDish(restaurant, item),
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

  // Per-line kitchen note. '' opens an empty note box; undefined closes it.
  const setItemNote = (key: string, notes: string | undefined) => {
    setCart((prev) => prev.map((c) => (c.cartKey === key ? { ...c, notes } : c)));
  };

  // Total quantity of a menu item across the cart. For plain items this is the
  // single line's qty; for items with modifiers it sums every variation, which
  // is what the badge on the "Add" button shows.
  const qtyInCart = (menuItemId: string) =>
    cart.reduce((sum, c) => (c.menuItemId === menuItemId ? sum + c.qty : sum), 0);

  // Directly set the cart quantity for a plain (no-modifier) item — backs the
  // − [n] + stepper. Modifier items never use this; they route through the modal.
  const setPlainItemQty = (item: MenuItem, newQty: number) => {
    const key = cartKey(item.id, []);
    setCart((prev) => {
      if (newQty <= 0) return prev.filter((c) => c.cartKey !== key);
      const existing = prev.find((c) => c.cartKey === key);
      if (existing) return prev.map((c) => (c.cartKey === key ? { ...c, qty: newQty } : c));
      return [
        ...prev,
        {
          cartKey: key,
          menuItemId: item.id,
          name: item.name,
          unitPriceInCents: item.priceInCents,
          taxes: taxesForDish(restaurant, item),
          qty: newQty,
          modifiers: [],
        },
      ];
    });
  };

  const subtotalCents = cart.reduce((sum, c) => sum + cartItemTotal(c), 0);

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
          modifiers: c.modifiers.map((m) => ({ priceInCents: m.priceInCents, quantity: m.quantity })),
        })),
        subtotalInCents: subtotalCents,
      }, { isGuest });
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
  // BOGO discounts can recompute) or the shopper signs out. If validation now fails, clear it.
  useEffect(() => {
    if (!appliedPromo) return;
    if (cart.length === 0 || subtotalCents === 0) {
      setAppliedPromo(null);
      return;
    }
    // The payment's amount is already set, so the total on screen must not change.
    if (step.kind === 'paying') return;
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
            modifiers: c.modifiers.map((m) => ({ priceInCents: m.priceInCents, quantity: m.quantity })),
          })),
          subtotalInCents: subtotalCents,
        }, { isGuest });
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
  }, [cart, subtotalCents, isGuest, step.kind]);

  const discountCents = appliedPromo?.discountInCents ?? 0;
  // Discounts come off before tax. The backend recomputes authoritatively at
  // checkout, so this is display-only.
  const lineDiscounts = cart.map((_, i) => appliedPromo?.lineDiscountsInCents?.[i] ?? 0);
  const taxCents = computeTaxInCents(
    cart.map((c, i) => ({
      totalInCents: cartItemTotal(c),
      discountInCents: lineDiscounts[i],
      taxes: c.taxes,
    })),
    discountCents - lineDiscounts.reduce((sum, d) => sum + d, 0),
  );

  // Tip — a kitchen tip for the pickup pilot (no driver yet), so it rides along
  // to the restaurant. Single input with a $/% unit toggle; tax is not charged on the tip.
  // Tipping only makes sense when paying online; pay-at-pickup hides it entirely and
  // never bills a tip, regardless of what may linger in the input.
  const [tipInput, setTipInput] = useState('');
  const [tipUnit, setTipUnit] = useState<'dollars' | 'percent'>('dollars');
  const showTip = paymentMethod !== 'IN_STORE';
  const tipCents = (() => {
    if (!showTip) return 0;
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

  // Scheduled-pickup slots for later today. If the chosen slot drifts too
  // close (the clock ticks every minute), fall back to ASAP.
  const minPickupMinutes = isOpenStatus?.minPickupMinutes ?? ASAP_PICKUP_MINUTES;
  const pickupSlots = buildPickupSlots(now, isOpenStatus?.closesAt, restaurant.timezone, minPickupMinutes);
  const pickupTime = form.watch('pickupTime');
  useEffect(() => {
    if (pickupTime !== 'ASAP' && !pickupSlots.some((s) => s.value === pickupTime)) {
      form.setValue('pickupTime', 'ASAP');
    }
  }, [pickupTime, pickupSlots, form]);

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

  const [availableRewards, setAvailableRewards] = useState<RedeemableReward[]>([]);
  const [appliedReward, setAppliedReward] = useState<RedeemableReward | null>(null);

  useEffect(() => {
    if (!session || !loyaltyActive) {
      setAvailableRewards([]);
      setAppliedReward(null);
      return;
    }
    let cancelled = false;
    void fetchShopperLoyaltyRewards().then((data) => {
      if (cancelled || !data) return;
      setAvailableRewards(data.rewards);
    });
    return () => {
      cancelled = true;
    };
  }, [session, loyaltyActive]);

  useEffect(() => {
    if (subtotalCents <= 0 && appliedReward) setAppliedReward(null);
  }, [subtotalCents, appliedReward]);

  // Layout breakpoint hook. Must be called unconditionally on every render —
  // keep it above the `step.kind === 'done'` early return below, or React sees
  // a different hook count once an order completes ("Rendered fewer hooks").
  const isDesktop = useMediaQuery('(min-width: 768px)');

  // Lock background scroll while the mobile cart sheet is open. The drawer
  // already locks the body, but on the standalone /menu page nothing does —
  // without this the page scrolls under the open sheet. Saving/restoring the
  // previous value keeps it safe even when the drawer's lock is also active.
  useEffect(() => {
    if (!sheetOpen || isDesktop) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sheetOpen, isDesktop]);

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
    if (!clientRequestIdRef.current) clientRequestIdRef.current = makeRequestId();

    try {
      const result = await checkout({
        restaurantId: restaurant.id,
        type: 'PICKUP',
        paymentMethod: values.paymentMethod,
        customerName: values.customerName,
        customerEmail: values.customerEmail,
        customerPhone: values.customerPhone,
        marketingOptIn: values.marketingOptIn,
        notes: values.notes || undefined,
        scheduledFor: values.pickupTime === 'ASAP' ? undefined : values.pickupTime,
        clientRequestId: clientRequestIdRef.current,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          name: c.name,
          quantity: c.qty,
          unitPriceInCents: c.unitPriceInCents,
          notes: c.notes?.trim() || undefined,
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
        loyaltyRewardId: appliedReward?.id,
      });
      clientRequestIdRef.current = null; // next checkout attempt gets a fresh id

      if (result.paymentMethod === 'IN_STORE') {
        setStep({ kind: 'done', paymentMethod: 'IN_STORE', pointsToEarn });
        setCart([]);
        setAppliedReward(null);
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
    const chosenPickup = form.getValues('pickupTime');
    const pickupLabel =
      chosenPickup === 'ASAP'
        ? `Ready for pickup in about ${minPickupMinutes} minutes.`
        : `Pickup at ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: restaurant.timezone }).format(new Date(chosenPickup))}.`;
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <div className="mb-6 text-5xl">✓</div>
        <h1 className="mb-3 text-3xl font-bold text-[var(--color-primary)]" style={{ fontFamily: themeHeadingFont }}>Order placed</h1>
        <p className="mb-2 font-semibold text-[var(--color-primary)]">{restaurant.posEnabled ? 'Waiting for the restaurant' : pickupLabel}</p>
        <p className="mb-4 text-[var(--color-muted)]">
          {step.paymentMethod === 'ONLINE'
            ? "We've received your payment. We'll email "
            : restaurant.posEnabled
              ? "Pay at pickup. We'll email "
              : "Pay when you pick up. We'll email "}
          <strong className="text-[var(--color-primary)]">{email}</strong>{' '}
          {restaurant.posEnabled
            ? 'as soon as the restaurant accepts your order, with your pickup time.'
            : 'when your order is ready.'}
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

  const cartCount = cart.reduce((sum, c) => sum + c.qty, 0);

  // At phone widths (<768px), on BOTH surfaces — the drawer (compact) and the
  // standalone /menu page (non-compact) — the cart moves out of the column and
  // into a bottom sheet you can pop open anytime. JS branch (not CSS `hidden`)
  // so the checkout form + Stripe Elements mount only once.
  // `isDesktop` is read from the hook hoisted above the early return.
  const useBottomSheet = !isDesktop;

  // Compact mode: drawer is full-screen on mobile (stack vertically) and ~768px
  // on desktop (side-by-side with a fixed-width cart column that won't get
  // squeezed by the unreliable `lg:` viewport breakpoint).
  // No top padding on the scroll containers: a `sticky top-0` child is clamped
  // to its container's content box, so any padding-top becomes a dead band the
  // category bar can't cover (items scroll up and peek through). The bar's own
  // `py-3` keeps the chips breathing under the drawer header.
  const containerClass = compact
    ? 'grid gap-5 pb-6 md:h-full md:min-h-0 md:gap-0 md:py-0 md:grid-cols-[1fr_18rem]'
    : 'grid gap-8 py-10 lg:grid-cols-3';
  const itemsColClass = compact
    ? 'min-w-0 md:min-h-0 md:overflow-y-auto md:pb-6 md:pr-4'
    : 'min-w-0 lg:col-span-2';
  const cartColClass = compact
    ? 'md:min-h-0 md:overflow-y-auto md:py-6 md:pl-4'
    : 'lg:col-span-1';
  const cartInnerClass = compact
    ? 'rounded-lg border border-[var(--color-border)] bg-white p-5'
    : 'sticky top-20 rounded-lg border border-[var(--color-border)] bg-white p-5';

  // The cart + checkout, rendered exactly once: in the side column on desktop,
  // or inside the mobile bottom sheet. Single mount keeps Stripe Elements and
  // the checkout form from being registered twice.
  const cartPanel = (
    <>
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
      {isSignedIn && (shopperProfile?.email || shopperProfile?.firstName) && (
        <p className="mb-3 text-xs text-[var(--color-muted)]">
          Signed in as{' '}
          <strong className="text-[var(--color-primary)]">
            {shopperProfile.email ??
              [shopperProfile.firstName, shopperProfile.lastName].filter(Boolean).join(' ')}
          </strong>
        </p>
      )}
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
                {step.kind === 'form' ? (
                  item.notes === undefined ? (
                    <button
                      type="button"
                      onClick={() => setItemNote(item.cartKey, '')}
                      className="mt-0.5 pl-6 text-xs text-[var(--color-muted)] underline hover:text-[var(--color-primary)]"
                    >
                      Add note
                    </button>
                  ) : (
                    <div className="mt-1 pl-6">
                      <input
                        type="text"
                        autoFocus={item.notes === ''}
                        value={item.notes}
                        maxLength={200}
                        placeholder="e.g. no squid, sauce on the side"
                        aria-label={`Note for ${item.name}`}
                        onChange={(e) => setItemNote(item.cartKey, e.target.value)}
                        onBlur={() => {
                          if (!item.notes?.trim()) setItemNote(item.cartKey, undefined);
                        }}
                        className="w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1 text-xs text-[var(--color-primary)]"
                      />
                    </div>
                  )
                ) : (
                  item.notes?.trim() && (
                    <p className="mt-0.5 pl-6 text-xs italic text-[var(--color-muted)]">{item.notes}</p>
                  )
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

          {isSignedIn && loyaltyActive && subtotalCents > 0 && (
            <RewardPicker
              rewards={availableRewards}
              applied={appliedReward}
              balance={loyaltyBalance}
              disabled={step.kind !== 'form'}
              onApply={(r) => setAppliedReward(r)}
              onRemove={() => setAppliedReward(null)}
            />
          )}

          {showTip && (
            <TipSelector
              tipInput={tipInput}
              tipUnit={tipUnit}
              tipCents={tipCents}
              disabled={step.kind !== 'form'}
              onInputChange={setTipInput}
              onUnitChange={setTipUnit}
            />
          )}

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
            {appliedReward && (
              <div className="flex justify-between text-green-700">
                <span>Reward (Free {appliedReward.name})</span>
                <span>$0.00</span>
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
                  setAppliedReward(null);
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
                isPaused={!!isOpenStatus?.paused}
                payAtPickupOnly={!!restaurant.posEnabled}
                closedReason={isOpenStatus?.reason}
                closedReopens={closedReopens}
                restaurantName={restaurant.name}
                pickupSlots={pickupSlots}
                minPickupMinutes={minPickupMinutes}
                theme={theme}
              />
            )}
          </div>
        </>
      )}
    </>
  );

  return (
    <>
      <div className={containerClass}>
        <div className={itemsColClass}>
          {visibleCategories.length > 1 && (
            // Skip/Uber-style category bar: chips that scroll horizontally and
            // stay pinned to the top of the menu's scroll area while you browse.
            <div
              className={`sticky top-0 z-20 mb-6 border-b border-[var(--color-border)] ${
                // Opaque background so items scroll cleanly under the pinned bar.
                // In the drawer the surroundings are `--color-surface` (the brand
                // background); the standalone /menu page is the near-white body
                // (#FAFAFA), so use white there — `--color-surface` would read as
                // a lone brand-colored band, which it isn't anywhere else.
                compact ? 'bg-[var(--color-surface)]' : 'bg-white'
              }`}
            >
              <div className="flex gap-2 overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button onClick={() => setActiveCategory(null)} className={categoryChipClass(!activeCategory)}>
                  All
                </button>
                {visibleCategories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={categoryChipClass(activeCategory === cat.id)}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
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
                        {item.modifierGroups.length > 0 ? (
                          // Customizable item: one tap can become several distinct
                          // cart lines, so a single stepper can't represent it.
                          // Keep an Add button (opens the modal) with a qty badge —
                          // the Uber Eats / SkipTheDishes pattern.
                          <div className="relative mt-1 shrink-0">
                            <button
                              onClick={() => handleAddItem(item)}
                              disabled={isOutOfStock}
                              className="rounded border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isOutOfStock ? 'Sold out' : 'Add'}
                            </button>
                            {qtyInCart(item.id) > 0 && (
                              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-xs font-bold text-white">
                                {qtyInCart(item.id)}
                              </span>
                            )}
                          </div>
                        ) : isOutOfStock ? (
                          <span className="mt-1 shrink-0 rounded border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-muted)]">
                            Sold out
                          </span>
                        ) : (
                          <QuantityStepper
                            qty={qtyInCart(item.id)}
                            onChange={(n) => setPlainItemQty(item, n)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {!useBottomSheet && (
          <div className={cartColClass}>
            <div className={cartInnerClass}>{cartPanel}</div>
          </div>
        )}
      </div>

      {useBottomSheet && (
        <>
          {/* Sticky bar — always reachable while scrolling. Tap to open the sheet. */}
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={`sticky bottom-0 z-10 mt-2 flex items-center justify-between border-t border-[var(--color-border)] bg-white py-3.5 text-left shadow-[0_-2px_12px_rgba(0,0,0,0.08)] ${
              // Full-bleed to the surface edge: the drawer body pads px-5,
              // the /menu page wraps px-4. Match so the bar isn't 4px short.
              compact ? '-mx-5 px-5' : '-mx-4 px-4'
            }`}
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
              <CartGlyph />
              {cartCount > 0 ? `${cartCount} item${cartCount === 1 ? '' : 's'}` : 'Your order'}
            </span>
            <span className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
              {cartCount > 0 && formatPrice(totalCents)}
              <span aria-hidden className="text-[var(--color-muted)]">▲</span>
            </span>
          </button>

          {/* Bottom sheet — the cart + checkout slide up over the menu. */}
          <div
            aria-hidden={!sheetOpen}
            className={`fixed inset-0 z-[60] ${sheetOpen ? '' : 'pointer-events-none'}`}
          >
            <div
              onClick={() => setSheetOpen(false)}
              className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${
                sheetOpen ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <div
              role="dialog"
              aria-label="Your order"
              className={`absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-2xl bg-white shadow-xl transition-transform duration-300 ease-out ${
                sheetOpen ? 'translate-y-0' : 'translate-y-full'
              }`}
            >
              <div className="relative flex items-center justify-end border-b border-[var(--color-border)] px-3 py-2.5">
                <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-[var(--color-border)]" />
                <button
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close order"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
                >
                  <span className="text-xl leading-none">×</span>
                </button>
              </div>
              <div className="overflow-y-auto px-5 py-4">{cartPanel}</div>
            </div>
          </div>
        </>
      )}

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

interface QuantityStepperProps {
  qty: number;
  onChange: (qty: number) => void;
}

/** − [n] + control. The number is editable so a quantity can be typed directly. */
function QuantityStepper({ qty, onChange }: QuantityStepperProps) {
  const stepBtn =
    'flex h-9 w-9 items-center justify-center text-lg font-semibold text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-30';
  return (
    <div className="mt-1 inline-flex shrink-0 items-center rounded border border-[var(--color-border)] bg-white">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={qty <= 0}
        onClick={() => onChange(qty - 1)}
        className={stepBtn}
      >
        −
      </button>
      <input
        type="number"
        min={0}
        inputMode="numeric"
        aria-label="Quantity"
        value={qty}
        onChange={(e) => {
          const n = parseInt(e.target.value, 10);
          onChange(Number.isFinite(n) && n > 0 ? n : 0);
        }}
        className="w-9 border-x border-[var(--color-border)] py-1.5 text-center text-sm font-semibold text-[var(--color-primary)] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        aria-label="Increase quantity"
        onClick={() => onChange(qty + 1)}
        className={stepBtn}
      >
        +
      </button>
    </div>
  );
}

/** Pill styling for the sticky horizontal category bar. */
function categoryChipClass(active: boolean) {
  return `shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition ${
    active
      ? 'bg-[var(--color-primary)] text-white'
      : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
  }`;
}

/** Small cart pictogram for the mobile bar — no icon dependency. */
function CartGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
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
  isPaused: boolean;
  payAtPickupOnly: boolean;
  closedReason?: string;
  closedReopens: string | null;
  restaurantName: string;
  pickupSlots: PickupSlot[];
  minPickupMinutes: number;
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
  isPaused,
  payAtPickupOnly,
  closedReason,
  closedReopens,
  restaurantName,
  pickupSlots,
  minPickupMinutes,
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

      {!isClosed && (
        <div>
          <label htmlFor="pickupTime" className="mb-1 block text-xs font-semibold text-[var(--color-muted)]">
            Pickup time
          </label>
          <select id="pickupTime" {...register('pickupTime')} className={inputClass}>
            <option value="ASAP">ASAP (about {minPickupMinutes} min)</option>
            {pickupSlots.map((s) => (
              <option key={s.value} value={s.value}>
                Today at {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <textarea
          placeholder="Pickup instructions (optional), e.g. extra napkins, call when here"
          rows={2}
          maxLength={500}
          {...register('notes')}
          className={inputClass}
        />
        {errors.notes && <p className={errorClass}>{errors.notes.message}</p>}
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

      {payAtPickupOnly && <p className="text-sm font-semibold text-[var(--color-primary)]">Pay at pickup</p>}

      {submitError && <p className="text-sm text-red-500">{submitError}</p>}

      {isClosed && (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">{isPaused ? 'Online ordering is paused.' : "We're closed right now."}</p>
          <p className="mt-0.5 text-xs">
            {isPaused ? (
              'Please try again in a few minutes.'
            ) : (
              <>
                {closedReason ? `${closedReason}. ` : ''}
                {closedReopens ? `We reopen ${closedReopens}.` : 'Check back during our normal hours.'}
              </>
            )}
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
          ? isPaused
            ? 'Paused — orders unavailable'
            : 'Closed — orders unavailable'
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

function RewardPicker({
  rewards,
  applied,
  balance,
  disabled,
  onApply,
  onRemove,
}: {
  rewards: RedeemableReward[];
  applied: RedeemableReward | null;
  balance: number | null;
  disabled: boolean;
  onApply: (r: RedeemableReward) => void;
  onRemove: () => void;
}) {
  if (applied) {
    return (
      <div className="mt-4 flex items-center justify-between rounded border border-green-200 bg-green-50 px-3 py-2 text-sm">
        <div>
          <span className="font-semibold text-green-800">Redeemed</span>
          <span className="ml-2 text-green-700">Free {applied.name} · {applied.pointCost} pts</span>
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

  const affordable = rewards.filter((r) => r.affordable);
  if (affordable.length === 0) return null;

  return (
    <div className="mt-4">
      <p className="mb-1 text-xs font-semibold text-[var(--color-muted)]">
        Redeem a reward{balance !== null ? ` (${balance} pts)` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        {affordable.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={disabled}
            onClick={() => onApply(r)}
            className="rounded border border-[var(--color-border)] px-3 py-1.5 text-sm text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
          >
            Free {r.name} · {r.pointCost} pts
          </button>
        ))}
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
