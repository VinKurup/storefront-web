import { API_URL, apiFetch } from './api'

export interface PublicReview {
  id: string
  rating: number
  text: string
  createdAt: string
  authorFirstName: string
}

export interface EligibleOrder {
  orderId: string
  orderNumber: number
}

/**
 * Public showcase reviews for a storefront host. No cookie needed — plain
 * fetch. On any non-ok response we return an empty list so the showcase
 * section can render null rather than surface an error.
 */
export async function fetchReviewsForHost(host: string, limit = 10): Promise<PublicReview[]> {
  const res = await fetch(
    `${API_URL}/v1/storefronts/reviews?host=${encodeURIComponent(host)}&limit=${limit}`,
  )
  if (!res.ok) return []
  const data = (await res.json()) as { reviews?: PublicReview[] }
  return data.reviews ?? []
}

/**
 * Orders the signed-in shopper is eligible to review (bridge-authed). Throws
 * on failure — the caller is actively gating a review form on this.
 */
export async function fetchEligibleOrders(): Promise<EligibleOrder[]> {
  const res = await apiFetch(`${API_URL}/v1/reviews/eligible-orders`)
  if (!res.ok) throw new Error('Failed to load eligible orders')
  return res.json()
}

/** Submit a review for an eligible order (bridge-authed). */
export async function submitReview(input: {
  orderId: string
  rating: number
  text: string
}): Promise<{ id: string; status: string }> {
  const res = await apiFetch(`${API_URL}/v1/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.message ?? 'Failed to submit your review')
  }
  return res.json()
}

/**
 * Resolve a receipt review token to an orderId for pre-filling the review
 * form. Public endpoint — plain fetch. Returns null on any non-ok response or
 * when the token is invalid/expired/foreign (server returns orderId: null);
 * the caller treats null as "no pre-fill" and falls back to the picker.
 */
export async function resolveReviewToken(t: string): Promise<string | null> {
  const res = await fetch(`${API_URL}/v1/storefronts/resolve-review-token?t=${encodeURIComponent(t)}`)
  if (!res.ok) return null
  const data = (await res.json()) as { orderId: string | null }
  return data.orderId ?? null
}

/**
 * The reward label a storefront offers for leaving a review (e.g. "10% off
 * your next order"), or null when none is configured. Non-ok → null.
 */
export async function fetchReviewReward(host: string): Promise<string | null> {
  const res = await fetch(`${API_URL}/v1/storefronts/review-reward?host=${encodeURIComponent(host)}`)
  if (!res.ok) return null
  const data = (await res.json()) as { label?: string | null }
  return data.label ?? null
}
