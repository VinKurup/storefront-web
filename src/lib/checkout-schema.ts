import { z } from 'zod';

// Email is the primary contact (we send order confirmations + status via
// email through Resend) and is required. Phone is optional — the restaurant
// can use it to call about an issue, but it's not the notification channel.
export const checkoutSchema = z.object({
  paymentMethod: z.enum(['ONLINE', 'IN_STORE']),
  customerName: z.string().trim().min(1, 'Name is required'),
  customerEmail: z.string().trim().email('Enter a valid email'),
  customerPhone: z
    .union([
      z.literal(''),
      z
        .string()
        .trim()
        .min(7, 'Enter a valid phone number')
        .regex(/^[+\d\s().-]+$/, 'Phone can only contain digits, spaces, and + ( ) -'),
    ])
    .optional(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
