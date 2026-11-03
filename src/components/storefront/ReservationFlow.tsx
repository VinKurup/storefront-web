import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { format, addDays, parseISO } from 'date-fns';
import {
  fetchAvailability,
  fetchReservationBuckets,
  bookReservation,
  type AvailabilitySlot,
  type Reservation,
  type StorefrontTheme,
} from '#/lib/api';
import { headingFontFamily } from './theme-utils';

type Step = 'pick' | 'contact' | 'confirmed';

interface ReservationFlowProps {
  slug: string;
  restaurantName: string;
  /**
   * When provided, the confirmation "Done" button calls this — used inside
   * the drawer to close it. When omitted, "Done" navigates to `/` (standalone
   * /book route).
   */
  onClose?: () => void;
  theme?: StorefrontTheme;
}

/**
 * The reservation flow body: three-step machine (pick → contact → confirmed)
 * shared by `/book` (standalone full page) and `ReservationDrawer` (slide-out
 * on the storefront home). Owns its own state — opening/closing the drawer
 * remounts this component, so each opening starts fresh at the pick step.
 */
export function ReservationFlow({ slug, restaurantName, onClose, theme }: ReservationFlowProps) {
  const themeHeadingFont = headingFontFamily(theme);
  const [step, setStep] = useState<Step>('pick');
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
  const [chosenSlot, setChosenSlot] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);

  return (
    <div className="space-y-4">
      {step === 'pick' && (
        <PickStep
          slug={slug}
          partySize={partySize}
          setPartySize={setPartySize}
          date={date}
          setDate={setDate}
          onPick={(slot) => {
            setChosenSlot(slot);
            setStep('contact');
          }}
        />
      )}

      {step === 'contact' && chosenSlot && (
        <ContactStep
          slug={slug}
          partySize={partySize}
          reservedAt={chosenSlot}
          onBack={() => setStep('pick')}
          onBooked={(r) => {
            setConfirmed(r);
            setStep('confirmed');
          }}
        />
      )}

      {step === 'confirmed' && confirmed && (
        <ConfirmedStep
          reservation={confirmed}
          restaurantName={restaurantName}
          onClose={onClose}
          headingFont={themeHeadingFont}
        />
      )}
    </div>
  );
}

/** Party size + date + open slots. Also used by the guest manage page to reschedule. */
export function PickStep({
  slug,
  partySize,
  setPartySize,
  date,
  setDate,
  onPick,
}: {
  slug: string;
  partySize: number;
  setPartySize: (n: number) => void;
  date: string;
  setDate: (d: string) => void;
  onPick: (slotIso: string) => void;
}) {
  // The party sizes the restaurant actually takes — the union of its enabled
  // reservation buckets. The picker must only offer these; anything outside a
  // bucket has no table and would always come back unsupported.
  const { data: buckets } = useQuery({
    queryKey: ['reservation-buckets', slug],
    queryFn: () => fetchReservationBuckets(slug),
  });

  const partySizes = useMemo(() => {
    if (!buckets) return [];
    const sizes = new Set<number>();
    for (const b of buckets) {
      for (let n = b.minPartySize; n <= b.maxPartySize; n++) sizes.add(n);
    }
    return [...sizes].sort((a, b) => a - b);
  }, [buckets]);

  // Once buckets load, snap the selection onto a valid size — the default of 2
  // (or a stale pick) may not be one the restaurant offers.
  useEffect(() => {
    if (partySizes.length > 0 && !partySizes.includes(partySize)) {
      setPartySize(partySizes[0]);
    }
  }, [partySizes, partySize, setPartySize]);

  const partySizeReady = partySizes.includes(partySize);

  // Explain the floor only when the restaurant doesn't take the smallest
  // parties — otherwise the dropdown silently starting at, say, 4 reads as a
  // bug and nudges a couple into booking a "4" they can't fill.
  const minParty = partySizes[0];
  const partyFloorNote =
    partySizes.length > 0 && minParty > 1
      ? `Reservations are for parties of ${minParty} or more — for smaller groups, please contact us.`
      : null;

  const { data: availability, isFetching } = useQuery({
    queryKey: ['availability', slug, date, partySize],
    queryFn: () => fetchAvailability(slug, date, partySize),
    enabled: partySizeReady,
  });

  return (
    <div className="space-y-6 rounded-2xl border border-[var(--color-border)] bg-white p-6">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Party size</span>
          <select
            value={partySizeReady ? partySize : ''}
            onChange={(e) => setPartySize(Number(e.target.value))}
            disabled={partySizes.length === 0}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {partySizes.length === 0 && <option value="">—</option>}
            {partySizes.map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'guest' : 'guests'}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Date</span>
          <input
            type="date"
            min={format(new Date(), 'yyyy-MM-dd')}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
          />
        </label>
      </div>

      {partyFloorNote && (
        <p className="-mt-2 text-xs text-[var(--color-muted)]">{partyFloorNote}</p>
      )}

      {buckets && partySizes.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--color-muted)]">
          Online reservations aren't available right now. Please call us to book.
        </p>
      ) : (
        <SlotGrid availability={availability} isFetching={isFetching} onPick={onPick} />
      )}
    </div>
  );
}

function SlotGrid({
  availability,
  isFetching,
  onPick,
}: {
  availability: { slots: AvailabilitySlot[]; partySizeUnsupported: boolean; closed: boolean } | undefined;
  isFetching: boolean;
  onPick: (iso: string) => void;
}) {
  if (isFetching && !availability) {
    return <p className="py-8 text-center text-sm text-[var(--color-muted)]">Checking availability…</p>;
  }
  if (!availability) return null;
  if (availability.closed) {
    return <p className="py-8 text-center text-sm text-[var(--color-muted)]">We're closed on this date.</p>;
  }
  if (availability.partySizeUnsupported) {
    return (
      <p className="py-8 text-center text-sm text-[var(--color-muted)]">
        We don't have a table for that party size. Please call us to discuss.
      </p>
    );
  }
  const open = availability.slots.filter((s) => s.available);
  if (open.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-[var(--color-muted)]">
        No openings on this date. Try another day.
      </p>
    );
  }
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase text-[var(--color-muted)]">Available times</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {open.map((s) => (
          <button
            key={s.time}
            onClick={() => onPick(s.time)}
            className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-medium text-[var(--color-primary)] transition hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white"
          >
            {format(parseISO(s.time), 'h:mm a')}
          </button>
        ))}
      </div>
    </div>
  );
}

function ContactStep({
  slug,
  partySize,
  reservedAt,
  onBack,
  onBooked,
}: {
  slug: string;
  partySize: number;
  reservedAt: string;
  onBack: () => void;
  onBooked: (r: Reservation) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const r = await bookReservation(slug, {
        partySize,
        reservedAt,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim(),
        notes: notes.trim() || undefined,
      });
      onBooked(r);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-white p-6"
    >
      <div className="rounded-lg bg-[var(--color-surface)] p-3 text-sm text-[var(--color-primary)]">
        {format(parseISO(reservedAt), 'EEEE, MMMM d · h:mm a')} · {partySize}{' '}
        {partySize === 1 ? 'guest' : 'guests'}
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Your name</span>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Phone</span>
        <input
          required
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Email</span>
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Notes (optional)</span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Allergies, occasion, seating preference…"
          className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
        />
      </label>

      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      <div className="flex justify-between">
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-[var(--color-muted)] hover:underline"
        >
          ← Change time
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? 'Booking…' : 'Confirm reservation'}
        </button>
      </div>
    </form>
  );
}

function ConfirmedStep({
  reservation,
  restaurantName,
  onClose,
  headingFont,
}: {
  reservation: Reservation;
  restaurantName: string;
  onClose?: () => void;
  headingFont?: string;
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-white p-8 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-2xl">
        ✓
      </div>
      <h2 className="text-2xl font-semibold text-[var(--color-primary)]" style={{ fontFamily: headingFont }}>You're booked!</h2>
      <p className="text-sm text-[var(--color-muted)]">
        We've reserved a table at {restaurantName} for {reservation.partySize}{' '}
        {reservation.partySize === 1 ? 'guest' : 'guests'} on{' '}
        <strong className="text-[var(--color-primary)]">
          {format(parseISO(reservation.reservedAt), 'EEEE, MMMM d · h:mm a')}
        </strong>
        .
      </p>
      <p className="text-xs text-[var(--color-muted)]">
        We've saved your contact info — call the restaurant directly if you need to make changes.
      </p>
      {onClose ? (
        <button
          onClick={onClose}
          className="inline-block rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-medium text-white"
        >
          Done
        </button>
      ) : (
        <Link
          to="/"
          className="inline-block rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-medium text-white"
        >
          Done
        </Link>
      )}
    </div>
  );
}
