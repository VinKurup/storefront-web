import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SignInButton, UserButton, useAuth, useUser } from '@clerk/react';
import {
  checkout,
  formatPrice,
  cartKey,
  cartItemTotal,
} from '#/lib/api';
import type {
  IsOpenResult,
  MenuItem,
  CartItem,
  SelectedModifier,
  Restaurant,
  MenuCategory,
  PaymentMethod,
} from '#/lib/api';
import { checkoutSchema, type CheckoutFormValues } from '#/lib/checkout-schema';
import { isCategoryAvailableNow } from '#/lib/menu-availability';
import { formatReopens } from './storefront/formatReopens';
import { ModifierModal } from './ModifierModal';
import { PaymentStep } from './PaymentStep';

const TAX_RATE = 0.05;

interface OrderFlowProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
  /** Compact mode collapses the side-by-side cart into a vertical stack and uses a
   *  dropdown category filter. Used when OrderFlow is rendered inside a drawer
   *  where Tailwind's viewport-based `lg:` breakpoints can't be trusted. */
  compact?: boolean;
  /** When supplied and closed, the submit button is disabled and a banner explains why. */
  isOpenStatus?: IsOpenResult;
}

type CheckoutStep =
  | { kind: 'form' }
  | { kind: 'paying'; clientSecret: string; orderId: string }
  | { kind: 'done'; paymentMethod: PaymentMethod };

export function OrderFlow({ restaurant, categories, compact = false, isOpenStatus }: OrderFlowProps) {
  const isClosed = isOpenStatus ? !isOpenStatus.isOpen : false;
  const closedReopens = isClosed ? formatReopens(isOpenStatus?.opensAt) : null;
  const { isSignedIn, user } = useUser();
  const { getToken } = useAuth();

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
    },
  });

  const paymentMethod = form.watch('paymentMethod');

  useEffect(() => {
    if (!isSignedIn || !user) return;
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
    if (fullName && !form.getValues('customerName')) form.setValue('customerName', fullName);
    const phone = user.primaryPhoneNumber?.phoneNumber;
    if (phone && !form.getValues('customerPhone')) form.setValue('customerPhone', phone);
    const email = user.primaryEmailAddress?.emailAddress;
    if (email && !form.getValues('customerEmail')) form.setValue('customerEmail', email);
  }, [isSignedIn, user, form]);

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
  const taxCents = Math.round(subtotalCents * TAX_RATE);
  const totalCents = subtotalCents + taxCents;

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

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
      const shopperToken = isSignedIn ? await getToken() : null;
      const result = await checkout(
        {
          restaurantId: restaurant.id,
          type: 'PICKUP',
          paymentMethod: values.paymentMethod,
          customerName: values.customerName,
          customerPhone: values.customerPhone,
          customerEmail: values.customerEmail || undefined,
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
          totalInCents: totalCents,
        },
        shopperToken,
      );

      if (result.paymentMethod === 'IN_STORE') {
        setStep({ kind: 'done', paymentMethod: 'IN_STORE' });
        setCart([]);
      } else {
        setStep({ kind: 'paying', clientSecret: result.clientSecret, orderId: result.orderId });
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  });

  if (step.kind === 'done') {
    const phone = form.getValues('customerPhone');
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <div className="mb-6 text-5xl">✓</div>
        <h1 className="mb-3 font-serif text-3xl font-bold text-[var(--color-primary)]">Order placed</h1>
        <p className="mb-8 text-[var(--color-muted)]">
          {step.paymentMethod === 'ONLINE'
            ? "We've received your payment. We'll text "
            : "Pay when you pick up. We'll text "}
          <strong className="text-[var(--color-primary)]">{phone}</strong> when your order is ready.
        </p>
        <button
          onClick={() => {
            setStep({ kind: 'form' });
            form.reset();
          }}
          className="rounded bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800"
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
    ? 'grid gap-5 py-6 md:grid-cols-[1fr_18rem]'
    : 'grid gap-8 py-10 lg:grid-cols-3';
  const itemsColClass = compact ? 'min-w-0' : 'lg:col-span-2';
  const cartColClass = compact ? '' : 'lg:col-span-1';
  const cartInnerClass = compact
    ? 'rounded-lg border border-[var(--color-border)] bg-white p-5 md:sticky md:top-4'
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
              <div key={cat.id} className="mb-8">
                <h2 className="mb-1 font-serif text-xl font-bold text-[var(--color-primary)]">{cat.name}</h2>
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
              <h2 className="font-serif text-lg font-bold text-[var(--color-primary)]">Your Order</h2>
              {isSignedIn ? (
                <UserButton />
              ) : (
                <SignInButton mode="modal">
                  <button className="text-xs font-semibold text-[var(--color-primary)] underline-offset-2 hover:underline">
                    Sign in
                  </button>
                </SignInButton>
              )}
            </div>
            <p className="mb-4 rounded bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
              Pickup at <strong className="text-[var(--color-primary)]">{restaurant.name}</strong>
              {restaurant.address && <> — {restaurant.address}</>}
            </p>
            {!isSignedIn && (
              <p className="mb-4 rounded bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
                Sign in to save your details and earn loyalty points on every order.
              </p>
            )}
            {isSignedIn && subtotalCents > 0 && (
              <p className="mb-4 rounded bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-muted)]">
                You'll earn{' '}
                <strong className="text-[var(--color-primary)]">
                  {Math.floor(subtotalCents / 100)} point{Math.floor(subtotalCents / 100) === 1 ? '' : 's'}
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

                <div className="mt-4 space-y-1 border-t border-[var(--color-border)] pt-3 text-sm">
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Subtotal</span>
                    <span>{formatPrice(subtotalCents)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Tax</span>
                    <span>{formatPrice(taxCents)}</span>
                  </div>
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
                        setStep({ kind: 'done', paymentMethod: 'ONLINE' });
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
          type="tel"
          placeholder="Phone number"
          autoComplete="tel"
          {...register('customerPhone')}
          className={inputClass}
        />
        {errors.customerPhone && <p className={errorClass}>{errors.customerPhone.message}</p>}
      </div>

      <div>
        <input
          type="email"
          placeholder="Email (optional)"
          autoComplete="email"
          {...register('customerEmail')}
          className={inputClass}
        />
        {errors.customerEmail && <p className={errorClass}>{errors.customerEmail.message}</p>}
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
        className="w-full rounded bg-[var(--color-primary)] py-3 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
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
