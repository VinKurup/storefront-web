import { z } from 'zod';

// Both email and phone are required so the restaurant can always reach the
// customer. Email is the notification channel (order confirmations + status
// via Resend); phone is needed for delivery dispatch and last-mile contact.
export const checkoutSchema = z.object({
  paymentMethod: z.enum(['ONLINE', 'IN_STORE']),
  customerName: z.string().trim().min(1, 'Name is required'),
  customerEmail: z.string().trim().email('Enter a valid email'),
  customerPhone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number')
    .regex(/^[+\d\s().-]+$/, 'Phone can only contain digits, spaces, and + ( ) -'),
  /**
   * Explicit marketing consent. Form initializes to false in OrderFlow's
   * defaultValues — CASL / CAN-SPAM rule out pre-checked boxes, so this
   * is a required boolean that the form sets to false until the user clicks.
   */
  marketingOptIn: z.boolean(),
  /** Order-level pickup instructions (item changes go on the cart line), shown on the order + receipt. */
  notes: z.string().trim().max(500, 'Keep it under 500 characters'),
  /** 'ASAP' (~20 min) or an ISO instant from buildPickupSlots. */
  pickupTime: z.string(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
