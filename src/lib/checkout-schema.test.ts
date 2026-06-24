import { describe, it, expect } from 'vitest';
import { checkoutSchema } from './checkout-schema';

const base = {
  paymentMethod: 'IN_STORE' as const,
  customerName: 'Jo Shopper',
  customerEmail: 'jo@example.com',
  customerPhone: '5551234567',
  marketingOptIn: false,
};

describe('checkoutSchema', () => {
  it('accepts smsOptIn=true', () => {
    const result = checkoutSchema.safeParse({ ...base, smsOptIn: true });
    expect(result.success).toBe(true);
  });

  it('requires smsOptIn to be present (boolean)', () => {
    const result = checkoutSchema.safeParse(base);
    expect(result.success).toBe(false);
  });

  it('accepts smsOptIn=false', () => {
    const result = checkoutSchema.safeParse({ ...base, smsOptIn: false });
    expect(result.success).toBe(true);
  });
});
