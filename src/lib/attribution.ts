import { API_URL } from './api';

const KEY = 'ryt_attr_token';

/** On first load, capture ?t=<token>, fire a tap, stash it, and strip it from the URL. */
export function captureAttributionFromUrl(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const t = params.get('t');
  if (!t) return;

  sessionStorage.setItem(KEY, t);

  fetch(`${API_URL}/v1/attribution/tap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: t }),
  }).catch(() => {
    /* tap is best-effort */
  });

  params.delete('t');
  const qs = params.toString();
  window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
}

export function getAttributionToken(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return sessionStorage.getItem(KEY) ?? undefined;
}
