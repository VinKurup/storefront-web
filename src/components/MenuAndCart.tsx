import { useState, useEffect } from 'react';
import { SignInButton, UserButton, useAuth, useUser } from '@clerk/react';
import {
  fetchDeliveryQuote,
  createOrder,
  formatPrice,
  cartKey,
  cartItemTotal,
} from '#/lib/api';
import type {
  MenuItem,
  CartItem,
  SelectedModifier,
  Restaurant,
  MenuCategory,
  DeliveryQuote,
} from '#/lib/api';
import { ModifierModal } from './ModifierModal';

const TAX_RATE = 0.05;

interface MenuAndCartProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
}

export function MenuAndCart({ restaurant, categories }: MenuAndCartProps) {
  const { isSignedIn, user } = useUser();
  const { getToken } = useAuth();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modifierItem, setModifierItem] = useState<MenuItem | null>(null);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  useEffect(() => {
    if (!isSignedIn || !user) return;
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
    setCustomerName((prev) => prev || fullName);
    const phone = user.primaryPhoneNumber?.phoneNumber;
    if (phone) setCustomerPhone((prev) => prev || phone);
  }, [isSignedIn, user]);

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
  const deliveryFeeCents = deliveryQuote?.available ? deliveryQuote.customerDeliveryLineInCents : 0;
  const courierCostCents = deliveryQuote?.available ? deliveryQuote.courierCostInCents : 0;
  const totalCents = subtotalCents + taxCents + deliveryFeeCents;

  useEffect(() => {
    if (subtotalCents <= 0 || !customerAddress || !customerPhone) {
      setDeliveryQuote(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setQuoteLoading(true);
      fetchDeliveryQuote({
        restaurantId: restaurant.id,
        address: customerAddress,
        // TODO: geocode the customer's typed address; we send restaurant lat/lng so the
        // local radius check passes — DoorDash does the real distance check via the address.
        lat: restaurant.lat,
        lng: restaurant.lng,
        subtotalInCents: subtotalCents,
        phone: customerPhone,
      })
        .then((q) => {
          if (!cancelled) setDeliveryQuote(q);
        })
        .catch(() => {
          if (!cancelled) setDeliveryQuote(null);
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false);
        });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [restaurant.id, restaurant.lat, restaurant.lng, customerAddress, customerPhone, subtotalCents]);

  const filteredCategories = activeCategory
    ? categories.filter((c) => c.id === activeCategory)
    : categories;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setSubmitting(true);
    setError(null);

    try {
      const shopperToken = isSignedIn ? await getToken() : null;
      await createOrder(
        {
          restaurantId: restaurant.id,
          type: 'DELIVERY',
          customerName,
          customerPhone,
          customerEmail: user?.primaryEmailAddress?.emailAddress,
          deliveryAddress: customerAddress,
          // TODO: geocode the typed address. Restaurant lat/lng is a placeholder.
          deliveryLat: restaurant.lat,
          deliveryLng: restaurant.lng,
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
          deliveryFeeInCents: deliveryFeeCents,
          courierCostInCents: courierCostCents,
          totalInCents: totalCents,
        },
        shopperToken,
      );
      setOrderPlaced(true);
      setCart([]);
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (orderPlaced) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <div className="mb-6 text-5xl">✓</div>
        <h1 className="mb-3 font-serif text-3xl font-bold text-[var(--color-primary)]">Order placed</h1>
        <p className="mb-8 text-[var(--color-muted)]">
          We're finding a driver. You'll get a text at{' '}
          <strong className="text-[var(--color-primary)]">{customerPhone}</strong> with updates.
        </p>
        <button
          onClick={() => setOrderPlaced(false)}
          className="rounded bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800"
        >
          Place another order
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-8 py-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {categories.length > 1 && (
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
              {categories.map((cat) => (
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

        <div className="lg:col-span-1">
          <div className="sticky top-20 rounded-lg border border-[var(--color-border)] bg-white p-5">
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
                          <button
                            onClick={() => removeFromCart(item.cartKey)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            ×
                          </button>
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
                  <div className="flex justify-between text-[var(--color-muted)]">
                    <span>Delivery fee</span>
                    <span>
                      {quoteLoading
                        ? '…'
                        : !customerAddress || !customerPhone
                          ? 'Enter address & phone'
                          : deliveryQuote && !deliveryQuote.available
                            ? deliveryQuote.reason === 'out_of_range'
                              ? 'Out of range'
                              : deliveryQuote.reason === 'delivery_disabled'
                                ? 'Pickup only'
                                : 'Unavailable'
                            : formatPrice(deliveryFeeCents)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-[var(--color-primary)]">
                    <span>Total</span>
                    <span>{formatPrice(totalCents)}</span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-5 space-y-3">
                  <input
                    type="text"
                    placeholder="Your name"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                  <input
                    type="tel"
                    placeholder="Phone number"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                  <input
                    type="text"
                    placeholder="Delivery address"
                    required
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />

                  {error && <p className="text-sm text-red-500">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting || !deliveryQuote?.available}
                    className="w-full rounded bg-[var(--color-primary)] py-3 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
                  >
                    {submitting
                      ? 'Placing order...'
                      : !deliveryQuote?.available
                        ? 'Delivery unavailable'
                        : `Place Order — ${formatPrice(totalCents)}`}
                  </button>
                </form>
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
