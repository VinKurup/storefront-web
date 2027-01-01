import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchShopperLoyaltyRewards, validateCoupon } from './api';

afterEach(() => vi.restoreAllMocks());

describe('fetchShopperLoyaltyRewards', () => {
  it('returns parsed rewards on 200', async () => {
    const payload = { loyaltyPoints: 250, rewards: [{ id: 'rw_1', name: 'Free Fries', pointCost: 200, menuItemId: 'mi_1', affordable: true }] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(payload) }));
    await expect(fetchShopperLoyaltyRewards()).resolves.toEqual(payload);
  });

  it('returns null on non-OK', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) }));
    await expect(fetchShopperLoyaltyRewards()).resolves.toBeNull();
  });
});

describe('validateCoupon', () => {
  const args = { restaurantId: 'r1', code: 'REGULAR', items: [], subtotalInCents: 1000 };
  const respond = (requiresSignIn?: boolean) => {
    const quote = { code: 'REGULAR', discountInCents: 100, summary: '10% off', requiresSignIn };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(quote) }));
    return quote;
  };

  it('refuses a guest when the promo needs sign-in', async () => {
    respond(true);
    await expect(validateCoupon(args, { isGuest: true })).rejects.toThrow('Sign in to use this promo');
  });

  it('accepts a signed-in shopper on the same promo', async () => {
    const quote = respond(true);
    await expect(validateCoupon(args, { isGuest: false })).resolves.toEqual(quote);
  });

  it.each([false, undefined])('accepts a guest when requiresSignIn is %s', async (requiresSignIn) => {
    const quote = respond(requiresSignIn);
    await expect(validateCoupon(args, { isGuest: true })).resolves.toEqual(quote);
  });
});
