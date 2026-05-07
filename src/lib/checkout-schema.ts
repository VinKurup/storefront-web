import { z } from 'zod';

export const checkoutSchema = z.object({
  paymentMethod: z.enum(['ONLINE', 'IN_STORE']),
  customerName: z.string().trim().min(1, 'Name is required'),
  customerPhone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number')
    .regex(/^[+\d\s().-]+$/, 'Phone can only contain digits, spaces, and + ( ) -'),
  customerEmail: z.union([z.literal(''), z.string().email('Enter a valid email')]).optional(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
