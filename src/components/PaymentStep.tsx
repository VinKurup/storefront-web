import { useState } from 'react';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { formatPrice } from '#/lib/api';

const PUBLISHABLE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;

// Singleton: loadStripe must only be called once per page lifecycle.
let stripePromise: Promise<Stripe | null> | null = null;
function getStripe(): Promise<Stripe | null> {
  if (!PUBLISHABLE_KEY) {
    throw new Error('VITE_STRIPE_PUBLISHABLE_KEY is not set');
  }
  if (!stripePromise) stripePromise = loadStripe(PUBLISHABLE_KEY);
  return stripePromise;
}

interface PaymentStepProps {
  clientSecret: string;
  totalInCents: number;
  onSuccess: () => void;
  onBack: () => void;
}

export function PaymentStep({ clientSecret, totalInCents, onSuccess, onBack }: PaymentStepProps) {
  return (
    <Elements stripe={getStripe()} options={{ clientSecret, appearance: { theme: 'stripe' } }}>
      <PaymentForm totalInCents={totalInCents} onSuccess={onSuccess} onBack={onBack} />
    </Elements>
  );
}

interface PaymentFormProps {
  totalInCents: number;
  onSuccess: () => void;
  onBack: () => void;
}

function PaymentForm({ totalInCents, onSuccess, onBack }: PaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setSubmitting(true);
    setError(null);

    const { error: confirmError, paymentIntent } = await stripe.confirmPayment({
      elements,
      // No redirect URL needed for cards without 3DS; Stripe will redirect for
      // 3DS-required methods and we'll resume on return.
      redirect: 'if_required',
      confirmParams: {
        return_url: window.location.href,
      },
    });

    if (confirmError) {
      setError(confirmError.message ?? 'Payment failed. Please try again.');
      setSubmitting(false);
      return;
    }

    if (paymentIntent?.status === 'succeeded') {
      onSuccess();
    } else {
      setError(`Unexpected payment status: ${paymentIntent?.status ?? 'unknown'}`);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <PaymentElement />
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="rounded border border-[var(--color-border)] px-4 py-3 text-sm font-semibold text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={!stripe || submitting}
          className="flex-1 rounded bg-[var(--color-primary)] py-3 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
        >
          {submitting ? 'Processing…' : `Pay ${formatPrice(totalInCents)}`}
        </button>
      </div>
    </form>
  );
}
