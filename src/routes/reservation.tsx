import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { z } from 'zod';
import { useTheme } from '#/lib/useTheme';
import {
  cancelGuestReservation,
  fetchGuestReservation,
  rescheduleGuestReservation,
} from '#/lib/api';
import { PickStep } from '#/components/storefront/ReservationFlow';
import { contrastText, headingFontFamily, primary } from '#/components/storefront/theme-utils';
import { storefrontByHostQuery } from './__root';

/**
 * Guest self-serve for a table reservation, reached from the signed
 * "Manage your reservation" link in the confirmation/reminder emails. The
 * token (`?t=`) is the only credential — no sign-in. Change or cancel here
 * notifies the restaurant (dashboard alert + email).
 */
export const Route = createFileRoute('/reservation')({
  component: ManageReservationPage,
  validateSearch: z.object({ t: z.string().optional() }),
  head: () => ({ meta: [{ title: 'Your Reservation' }] }),
});

type Mode = 'view' | 'change' | 'confirm-cancel';

function ManageReservationPage() {
  const { t } = Route.useSearch();
  const { data: sf } = useQuery(storefrontByHostQuery(window.location.host));
  useTheme(sf?.storefront.theme);
  const slug = sf?.restaurant.slug;
  const theme = sf?.storefront.theme;
  const queryClient = useQueryClient();
  const queryKey = ['guest-reservation', slug, t];

  const { data: reservation, error, isLoading } = useQuery({
    queryKey,
    queryFn: () => fetchGuestReservation(slug!, t!),
    enabled: Boolean(slug && t),
    retry: false,
  });

  const [mode, setMode] = useState<Mode>('view');
  const [notice, setNotice] = useState<string | null>(null);
  const [partySize, setPartySize] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(null);

  const onDone = (msg: string) => (updated: unknown) => {
    queryClient.setQueryData(queryKey, updated);
    setMode('view');
    setNotice(msg);
  };
  const reschedule = useMutation({
    mutationFn: (input: { reservedAt: string; partySize: number }) => rescheduleGuestReservation(slug!, t!, input),
    onSuccess: onDone('Your reservation has been updated. We sent a confirmation email.'),
  });
  const cancel = useMutation({
    mutationFn: () => cancelGuestReservation(slug!, t!),
    onSuccess: onDone('Your reservation has been cancelled.'),
  });

  const restaurantName = sf?.restaurant.name ?? 'the restaurant';
  const buttonStyle = { backgroundColor: primary(theme), color: contrastText(primary(theme)) };

  let body: React.ReactNode;
  if (!t) {
    body = <p className="text-[var(--color-muted)]">This link is missing its code. Use the link in your confirmation email.</p>;
  } else if (isLoading || !sf) {
    body = <p className="text-[var(--color-muted)]">Loading…</p>;
  } else if (error || !reservation) {
    body = (
      <p className="text-[var(--color-muted)]">
        {error instanceof Error ? error.message : 'This link is invalid or has expired'}. Please contact {restaurantName}.
      </p>
    );
  } else {
    const when = parseISO(reservation.reservedAt);
    const changeable = reservation.status === 'CONFIRMED' && when.getTime() > Date.now();
    const actionError = (reschedule.error ?? cancel.error) as Error | null;

    body = (
      <div className="space-y-4">
        {notice && <p className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-900">{notice}</p>}

        <div className="rounded-2xl border border-[var(--color-border)] bg-white p-6">
          <p className="text-xs font-medium uppercase text-[var(--color-muted)]">
            {reservation.status === 'CANCELLED' ? 'Cancelled' : 'Your reservation'}
          </p>
          <p className={`mt-1 text-lg font-semibold text-[var(--color-primary)] ${reservation.status === 'CANCELLED' ? 'line-through' : ''}`}>
            {format(when, 'EEEE, MMMM d')} at {format(when, 'h:mm a')}
          </p>
          <p className="text-sm text-[var(--color-muted)]">
            Party of {reservation.partySize} · {reservation.customerName}
          </p>
        </div>

        {actionError && <p className="text-sm text-red-500">{actionError.message}</p>}

        {changeable && mode === 'view' && (
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => {
                setPartySize(reservation.partySize);
                setDate(format(when, 'yyyy-MM-dd'));
                setMode('change');
                setNotice(null);
              }}
              style={buttonStyle}
              className="rounded px-5 py-2.5 text-sm font-semibold transition hover:opacity-90"
            >
              Change time or party size
            </button>
            <button
              onClick={() => {
                setMode('confirm-cancel');
                setNotice(null);
              }}
              className="rounded border border-[var(--color-border)] px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
            >
              Cancel reservation
            </button>
          </div>
        )}

        {changeable && mode === 'change' && partySize !== null && date !== null && slug && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--color-muted)]">Pick a new time{reschedule.isPending ? ' (saving…)' : ''}:</p>
            <PickStep
              slug={slug}
              partySize={partySize}
              setPartySize={setPartySize}
              date={date}
              setDate={setDate}
              onPick={(slot) => {
                if (!reschedule.isPending) reschedule.mutate({ reservedAt: slot, partySize });
              }}
            />
            <button onClick={() => setMode('view')} className="text-sm text-[var(--color-muted)] hover:underline">
              Keep my current reservation
            </button>
          </div>
        )}

        {changeable && mode === 'confirm-cancel' && (
          <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-900">Cancel your reservation? {restaurantName} will be notified.</p>
            <div className="flex gap-3">
              <button
                onClick={() => cancel.mutate()}
                disabled={cancel.isPending}
                className="rounded bg-red-600 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {cancel.isPending ? 'Cancelling…' : 'Yes, cancel'}
              </button>
              <button onClick={() => setMode('view')} className="text-sm text-[var(--color-muted)] hover:underline">
                Keep it
              </button>
            </div>
          </div>
        )}

        {!changeable && reservation.status === 'CONFIRMED' && (
          <p className="text-sm text-[var(--color-muted)]">This reservation has started. Please contact {restaurantName} directly.</p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6">
        <Link to="/" className="text-sm text-[var(--color-muted)] hover:underline">
          ← Back to {restaurantName}
        </Link>
        <h1
          className="mt-2 text-3xl font-bold text-[var(--color-primary)]"
          style={{ fontFamily: headingFontFamily(theme) }}
        >
          Your Reservation
        </h1>
      </div>
      {body}
    </div>
  );
}

