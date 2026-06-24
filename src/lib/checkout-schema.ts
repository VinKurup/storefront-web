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
  /**
   * Explicit consent to transactional order-status SMS (ready / cancelled).
   * Initializes to false in OrderFlow's defaultValues; set true only when the
   * customer clicks the checkbox. Opt-out afterward is via texting STOP.
   */
  smsOptIn: z.boolean(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
