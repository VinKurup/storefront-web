import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchShopperLoyaltyRewards } from './api';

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
