import type { DishTax } from './tax';

/**
 * On platform-owned hosts (runyourtable.com and its subdomains), the SPA hits
 * the API directly at its absolute origin. On custom-domain hosts, it hits
 * a same-origin `/api/*` path, which the `rt-storefront-edge` Cloudflare
 * Worker proxies to the API while preserving the shopper session cookie.
 *
 * The cookie carve-out matters: a cookie scoped to `.runyourtable.com` is
 * not sent by browsers on a request from `theirrestaurant.com` to
 * `api.runyourtable.com` (different registrable domains). Safari ITP and the
 * Chrome third-party-cookie phase-out enforce this. Same-origin via the
 * worker sidesteps both.
 */
function isCustomDomainHost(host: string): boolean {
  const base = (import.meta.env.VITE_BASE_DOMAIN as string | undefined) ?? 'runyourtable.com';
  const hostname = host.split(':')[0];
  return host !== base && !host.endsWith(`.${base}`) && hostname !== 'localhost' && !hostname.endsWith('.localhost');
}

export const API_URL =
  typeof window !== 'undefined' && isCustomDomainHost(window.location.host)
    ? '/api'
    : (import.meta.env.VITE_API_URL || 'http://localhost:4000');

/**
 * CSRF token for the bridge session, set by BridgeSessionProvider after
 * redeem (or after fetchBridgeSession rehydrates an existing cookie). Read
 * by `apiFetch` to populate the `X-CSRF-Token` header on unsafe methods.
 *
 * Held module-level (not in React state) so non-React code paths can read
 * it without prop-drilling. The token's secret value never leaves memory —
 * it is paired against the httpOnly session cookie server-side.
 */
let csrfToken: string | null = null;
export function setBridgeCsrfToken(token: string | null): void {
  csrfToken = token;
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Wraps `fetch` with the bridge-session conventions: always sends cookies
 * (`credentials: 'include'`) and attaches `X-CSRF-Token` on unsafe methods
 * if a token is set.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (UNSAFE_METHODS.has(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }
  return fetch(input, { ...init, headers, credentials: 'include' });
}

// ─── Types (mirror of courier-web/src/lib/api.ts; trimmed to storefront usage) ──

export type DeliveryOffsetMode = 'PASSTHROUGH' | 'ABSORB_ALL' | 'FIXED_OFFSET' | 'FREE_OVER_THRESHOLD';

export type PaymentMethod = 'ONLINE' | 'IN_STORE';

export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

/** One weekly recurring open window. Times are "HH:MM" 24h, restaurant-local. */
export interface OperatingHour {
  id: string;
  dayOfWeek: DayOfWeek;
  openTime: string;
  closeTime: string;
  isDelivery: boolean;
  isPickup: boolean;
  isDineIn: boolean;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  address: string;
  address2?: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  lat: number;
  lng: number;
  phone: string;
  email?: string;
  timezone: string;
  isActive: boolean;
  deliveryEnabled: boolean;
  acceptedPaymentMethods: PaymentMethod[];
  /** Orders go to the restaurant's POS: pay at pickup only, and the restaurant accepts each order. */
  posEnabled?: boolean;
  /** Server-computed sales-tax rate (percent) for this restaurant's province. */
  taxRatePercent?: number;
  acceptsReservations: boolean;
  defaultTurnTimeMinutes: number;
  /** Weekly hours, restaurant-local. Drives the storefront Hours section so it
   * never drifts from the open/closed logic. Absent on non-storefront reads. */
  operatingHours?: OperatingHour[];
  organization?: {
    id: string;
    brandProfile?: Record<string, unknown>;
    assets?: Record<string, unknown>;
    storefront?: Storefront;
    loyaltyProgram?: { isActive: boolean } | null;
  };
}

/**
 * The API's verdict on a single theme font: whether the platform can render
 * it, and (if so) the exact `font-family` value to apply. Computed server-side
 * from the canonical font catalog so the renderer holds no font list of its own.
 */
export interface ResolvedFont {
  requested: string;
  renderable: boolean;
  family: string | null;
  source: 'google' | 'fontshare' | null;
  cssFamily: string | null;
}

export interface ResolvedThemeFonts {
  heading: ResolvedFont | null;
  body: ResolvedFont | null;
  /** CDN stylesheet URLs to inject (one per font source actually in use). */
  stylesheets: string[];
}

export interface StorefrontTheme {
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  accentColor?: string;
  headingFont?: string;
  bodyFont?: string;
  heroImageUrl?: string;
  borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'full';
  spacing?: 'compact' | 'normal' | 'spacious';
  headingStyle?: 'editorial' | 'modern' | 'friendly' | 'classic' | 'heavy';
  /** Server-resolved font verdict — populated on read responses, never stored. */
  resolvedFonts?: ResolvedThemeFonts;
}

export interface StorefrontSection {
  id: string;
  type:
    | 'hero'
    | 'about'
    | 'featured'
    | 'menu'
    | 'cta'
    | 'gallery'
    | 'hours'
    | 'footer'
    | 'testimonials'
    | 'reviews'
    | 'faq'
    | 'reservation'
    | 'split_hero'
    | 'full_bleed_banner'
    | 'image_grid'
    | 'carousel'
    | 'columns';
  props: Record<string, unknown>;
}

export type StorefrontMode = 'full' | 'ordering_only';

export interface StorefrontNavItem {
  label: string;
  /** Must match a section.id; renderer uses it as an in-page anchor. */
  anchor: string;
}

export interface StorefrontHeader {
  logoUrl?: string;
  logoAssetId?: string;
  navItems?: StorefrontNavItem[];
  sticky?: boolean;
  /** split (default): logo left, nav right. spread: nav spaced evenly across the width after the logo. */
  layout?: 'split' | 'spread';
}

export interface StorefrontSocialLink {
  platform: string;
  url: string;
}

export interface StorefrontFooter {
  text?: string;
  socialLinks?: StorefrontSocialLink[];
  showPoweredBy?: boolean;
}

export interface Storefront {
  id: string;
  subdomain: string;
  customDomain?: string;
  theme?: StorefrontTheme;
  sections?: StorefrontSection[];
  header?: StorefrontHeader;
  footer?: StorefrontFooter;
  seoTitle?: string;
  seoDescription?: string;
  faviconUrl?: string;
  isLive: boolean;
  storefrontMode: StorefrontMode;
}

export interface Modifier {
  id: string;
  name: string;
  priceInCents: number;
  isDefault: boolean;
  isAvailable: boolean;
  /** The POS's id, for a menu that comes from a POS. */
  externalId?: string | null;
}

export interface ModifierGroup {
  id: string;
  name: string;
  description?: string;
  minSelections: number;
  maxSelections: number;
  modifiers: Modifier[];
}

export interface MenuItem {
  id: string;
  name: string;
  description?: string;
  priceInCents: number;
  compareAtPriceInCents?: number;
  imageUrl?: string;
  status: string;
  tags: string[];
  /** The POS's id and taxes, for a menu that comes from a POS. */
  externalId?: string | null;
  taxes?: DishTax[];
  modifierGroups: Array<{ group: ModifierGroup; sortOrder: number }>;
}

export interface MenuCategory {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  isActive: boolean;
  // When false, the category renders in MenuDisplay (brand showcase) but is
  // hidden from OrderFlow (the cart). Use for view-only categories like
  // alcohol that aren't legal to sell online.
  isOrderable: boolean;
  // Time-of-day availability in the restaurant's local timezone, "HH:MM" 24h.
  // Both null = always available. If from > to, the window crosses midnight.
  availableFrom: string | null;
  availableTo: string | null;
  items: Array<{ item: MenuItem; sortOrder: number }>;
}

export interface SelectedModifier {
  modifierId: string;
  name: string;
  priceInCents: number;
  quantity: number;
}

export interface CartItem {
  cartKey: string;
  menuItemId: string;
  name: string;
  unitPriceInCents: number;
  taxes: DishTax[];
  qty: number;
  modifiers: SelectedModifier[];
  /** Kitchen note for this line (e.g. "no squid"). Undefined = no note box open. */
  notes?: string;
}

// ─── Storefront resolution ─────────────────────────────────────────────────

export interface StorefrontResponse {
  storefront: Storefront;
  restaurant: Restaurant;
  menu: MenuCategory[];
}

/**
 * Resolve the current hostname to its storefront + restaurant + menu.
 * The server reads Host from the query param; we send the visible hostname so
 * dev environments and proxies all go through the same code path.
 */
export async function fetchStorefrontByHost(host: string): Promise<StorefrontResponse> {
  const res = await fetch(`${API_URL}/v1/storefronts/by-host?host=${encodeURIComponent(host)}`);
  if (!res.ok) throw new Error('Storefront not found');
  const data = await res.json();
  if (data?.storefront) {
    data.storefront.sections = normalizeSections(data.storefront.sections);
  }
  return data;
}

/**
 * Fetch the draft preview using a token minted by the operator dashboard.
 * Token resolution returns the same shape as fetchStorefrontByHost, but with
 * draft fields layered over published and the isLive gate bypassed.
 */
export async function fetchStorefrontPreview(token: string): Promise<StorefrontResponse> {
  const res = await fetch(`${API_URL}/v1/storefronts/preview?token=${encodeURIComponent(token)}`);
  if (!res.ok) throw new Error('Preview unavailable');
  const data = await res.json();
  if (data?.storefront) {
    data.storefront.sections = normalizeSections(data.storefront.sections);
  }
  return data;
}

// sections is a Prisma JsonValue column — the agent (via MCP update_storefront)
// can write any JSON shape, including a stringified array. Recover when we can,
// drop to [] otherwise, so consumers never see a non-array.
function normalizeSections(raw: unknown): StorefrontSection[] {
  if (Array.isArray(raw)) return raw as StorefrontSection[];
  if (typeof raw === 'string') {
    const parsed = parseLenient(raw);
    if (Array.isArray(parsed)) return parsed as StorefrontSection[];
  }
  return [];
}

// LLM-written JSON strings sometimes contain bogus escape sequences like `\s`
// (the model meant `\n` but typo'd). Try strict parse first; on failure, strip
// any backslash that isn't followed by a valid JSON escape character and retry.
function parseLenient(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const repaired = raw.replace(/\\([^"\\/bfnrtu])/g, '$1');
    try {
      return JSON.parse(repaired);
    } catch {
      return null;
    }
  }
}

// ─── Open-status (operating hours + exceptions) ─────────────────────────────

export interface IsOpenResult {
  isOpen: boolean;
  /** ISO timestamp when the restaurant next opens (or current open instant if open). */
  opensAt?: string;
  /** ISO timestamp when the restaurant closes (only present when isOpen=true). */
  closesAt?: string;
  /** Human-readable reason when an exception is in effect (e.g. "Canada Day"). */
  reason?: string;
  /** Within opening hours, but not taking orders right now. */
  paused?: boolean;
  /** Shortest time to pickup, if the restaurant's POS has set one. */
  minPickupMinutes?: number;
  /** What the POS says is out of stock, by its own ids. */
  outOfStock?: { dishIds: string[]; optionIds: string[] };
}

export async function fetchRestaurantIsOpen(restaurantId: string): Promise<IsOpenResult> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/${restaurantId}/is-open`);
  if (!res.ok) throw new Error('Failed to fetch open status');
  return res.json();
}

// ─── Delivery / order ──────────────────────────────────────────────────────

export interface CheckoutRequest {
  restaurantId: string;
  type?: 'DELIVERY' | 'PICKUP' | 'DINE_IN';
  paymentMethod: PaymentMethod;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  items: Array<{
    menuItemId?: string;
    name: string;
    quantity: number;
    unitPriceInCents: number;
    notes?: string;
    modifiers?: Array<{
      modifierId?: string;
      name: string;
      priceInCents: number;
      quantity?: number;
    }>;
  }>;
  subtotalInCents: number;
  taxInCents: number;
  tipInCents?: number;
  totalInCents: number;
  notes?: string;
  /** Scheduled pickup instant (ISO). Omit for ASAP. Server checks it's >= now+20 min and before close. */
  scheduledFor?: string;
  /** Server validates + recomputes the discount. Client value is ignored. */
  couponCode?: string;
  /** Loyalty reward to redeem; server validates points and applies the discount. */
  loyaltyRewardId?: string;
  /** Customer checked the "email me deals" box on the checkout form. */
  marketingOptIn?: boolean;
  /** Idempotency key for this checkout attempt; dedups double-submits server-side. */
  clientRequestId?: string;
}

export type CheckoutResponse =
  | {
      orderId: string;
      paymentMethod: 'IN_STORE';
      totalInCents: number;
      discountInCents: number;
      reviewToken?: string;
    }
  | {
      orderId: string;
      paymentMethod: 'ONLINE';
      clientSecret: string;
      paymentIntentId: string;
      totalInCents: number;
      discountInCents: number;
      reviewToken?: string;
    };

export interface CouponQuoteResponse {
  code: string;
  discountInCents: number;
  /** Per item, in the order they were sent. All 0 when the discount is on the whole order. */
  lineDiscountsInCents?: number[];
  summary: string;
  /** The promo depends on the shopper's account or history, so checkout refuses it for guests. */
  requiresSignIn?: boolean;
}

export async function validateCoupon(args: {
  restaurantId: string;
  code: string;
  items: Array<{
    menuItemId?: string;
    quantity: number;
    unitPriceInCents: number;
    modifiers: Array<{ priceInCents: number; quantity: number }>;
  }>;
  subtotalInCents: number;
}, { isGuest }: { isGuest: boolean }): Promise<CouponQuoteResponse> {
  const res = await fetch(`${API_URL}/v1/coupons/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Promo code is invalid');
  }
  const quote: CouponQuoteResponse = await res.json();
  if (quote.requiresSignIn && isGuest) {
    throw new Error('Sign in to use this promo. We need to check your account first.');
  }
  return quote;
}

export async function checkout(req: CheckoutRequest): Promise<CheckoutResponse> {
  // Bridge session cookie (if signed in) is attached automatically by apiFetch
  // via credentials: 'include'. Guest checkout works the same way — no cookie,
  // server treats as unauthenticated. The Bearer-token path is retired.
  const res = await apiFetch(`${API_URL}/v1/payments/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Failed to start checkout');
  }
  return res.json();
}

// ─── Shopper bridge (handoff/redeem/session) ─────────────────────────────────

export interface BridgeSessionResponse {
  csrfToken: string;
  shopperId: string;
  organizationId: string;
}

/**
 * POST to the primary auth domain to mint a single-use handoff token. The
 * Clerk shopper bearer token authenticates the caller; the returned token
 * has a 60s TTL and is bound to the tenantOrigin baked in.
 */
export async function mintBridgeHandoff(
  clerkToken: string,
  tenantOrigin: string,
): Promise<{ token: string }> {
  const res = await fetch(`${API_URL}/v1/shopper/bridge/handoff/mint`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${clerkToken}`,
    },
    body: JSON.stringify({ tenantOrigin }),
  });
  if (!res.ok) {
    throw new Error('Failed to mint handoff token');
  }
  return res.json();
}

/**
 * Redeem a handoff token at the tenant origin. Server validates that the
 * request Origin matches the token's bound tenant, then issues the bridge
 * session cookie and returns the CSRF token (held in memory by the page).
 *
 * Deduped by token so React StrictMode's double-effect doesn't fire two
 * requests for the same token (the second would 401 — single-use server-
 * side). Both callers await the same promise and get the same result.
 */
const inflightRedeems = new Map<string, Promise<BridgeSessionResponse>>();
export async function redeemBridgeHandoff(token: string): Promise<BridgeSessionResponse> {
  let p = inflightRedeems.get(token);
  if (!p) {
    p = doRedeem(token);
    inflightRedeems.set(token, p);
    // Keep the promise around briefly after it resolves so a late second
    // StrictMode-triggered call still gets the cached result. After 30s,
    // drop it so the map doesn't grow forever.
    void p.finally(() => {
      setTimeout(() => inflightRedeems.delete(token), 30_000);
    });
  }
  return p;
}

async function doRedeem(token: string): Promise<BridgeSessionResponse> {
  const res = await apiFetch(`${API_URL}/v1/shopper/bridge/handoff/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) {
    throw new Error('Failed to redeem handoff token');
  }
  const data = (await res.json()) as BridgeSessionResponse;
  setBridgeCsrfToken(data.csrfToken);
  return data;
}

/**
 * Fetch the current bridge session for the cookie on the request. Returns
 * null when the visitor isn't signed in (normal anonymous state, not an
 * error). Throws only on transport failure or the rare 401 case (origin
 * mismatch — a real security signal).
 */
export async function fetchBridgeSession(): Promise<BridgeSessionResponse | null> {
  const res = await apiFetch(`${API_URL}/v1/shopper/bridge/session`);
  if (!res.ok) {
    throw new Error('Bridge session fetch failed');
  }
  const data = (await res.json()) as { session: BridgeSessionResponse | null };
  if (!data.session) return null;
  setBridgeCsrfToken(data.session.csrfToken);
  return data.session;
}

/** Revoke the bridge session for this tenant (does not affect Clerk session on primary). */
export async function logoutBridgeSession(): Promise<void> {
  await apiFetch(`${API_URL}/v1/shopper/bridge/session/logout`, { method: 'POST' });
  setBridgeCsrfToken(null);
}

export interface ShopperLoyaltyRow {
  customerId: string;
  organizationId: string;
  loyaltyPoints: number;
  totalOrders: number;
  totalSpentInCents: number;
}

/**
 * GET a bridge-authed shopper resource, returning null on ANY failure — both
 * HTTP error responses (not signed in, 401/403/404) and transport rejections
 * (offline, DNS, cancelled mid-flight, the iOS "Load failed"). These are
 * passive reads nobody is waiting on; the callers all treat null as "unknown"
 * and render a sensible empty state, so a network blip must not surface as an
 * unhandled promise rejection.
 */
async function getShopperResourceOrNull<T>(path: string): Promise<T | null> {
  try {
    const res = await apiFetch(`${API_URL}${path}`);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Fetch the signed-in shopper's loyalty balance at the current storefront's
 * org. Bridge-authed (cookie) — the bearer-authed `/v1/shopper/loyalty` route
 * is for primary-host callers and 401s against the storefront's cookie session.
 * Returns 0 or 1 rows scoped to this org; the caller still filters by
 * organizationId. Returns null on auth/transport failure (caller treats
 * absence as "unknown").
 */
export function fetchShopperLoyalty(): Promise<ShopperLoyaltyRow[] | null> {
  return getShopperResourceOrNull<ShopperLoyaltyRow[]>('/v1/shopper/loyalty-balance');
}

export interface RedeemableReward {
  id: string;
  name: string;
  pointCost: number;
  menuItemId: string;
  affordable: boolean;
}

export interface RedeemableRewardsResponse {
  loyaltyPoints: number;
  rewards: RedeemableReward[];
}

/**
 * Redeemable loyalty rewards for the signed-in shopper at this storefront's org,
 * with balance + affordability per reward. Bridge-authed. Null on failure / not
 * signed in — the caller treats that as "no rewards to show".
 */
export function fetchShopperLoyaltyRewards(): Promise<RedeemableRewardsResponse | null> {
  return getShopperResourceOrNull<RedeemableRewardsResponse>('/v1/shopper/loyalty-rewards');
}

export interface ShopperProfile {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
}

/**
 * The signed-in shopper's Clerk profile (bridge-authed). Lets the storefront
 * show who's signed in and pre-fill checkout. Returns null on auth/transport
 * failure (caller leaves identity hidden / form blank).
 */
export function fetchShopperProfile(): Promise<ShopperProfile | null> {
  return getShopperResourceOrNull<ShopperProfile>('/v1/shopper/profile');
}

// ─── Marketing opt-in (bridge-authed) ──────────────────────────────────────

export interface MarketingOptInStatus {
  optedIn: boolean;
  hasCustomerRow: boolean;
}

export function fetchMarketingOptInStatus(): Promise<MarketingOptInStatus | null> {
  return getShopperResourceOrNull<MarketingOptInStatus>('/v1/shopper/marketing-opt-in');
}

export async function setMarketingOptIn(
  source: 'post-signin' | 'profile',
): Promise<{ ok: boolean; customerId?: string }> {
  const res = await apiFetch(`${API_URL}/v1/shopper/marketing-opt-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source }),
  });
  if (!res.ok) return { ok: false };
  return (await res.json()) as { ok: boolean; customerId?: string };
}

// ─── Helpers ───────────────────────────────────────────────────────────────

export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function cartKey(menuItemId: string, modifiers: SelectedModifier[]): string {
  const sortedIds = modifiers.map((m) => m.modifierId).sort().join(',');
  return `${menuItemId}|${sortedIds}`;
}

export function cartItemTotal(item: CartItem): number {
  const modifierTotal = item.modifiers.reduce((sum, m) => sum + m.priceInCents * (m.quantity || 1), 0);
  return (item.unitPriceInCents + modifierTotal) * item.qty;
}

// ─── Reservations (public storefront booking) ───────────────────────────────

export interface AvailabilitySlot {
  time: string;
  available: boolean;
}

export interface AvailabilityResult {
  slots: AvailabilitySlot[];
  partySizeUnsupported: boolean;
  closed: boolean;
}

export interface ReservationBucket {
  label: string;
  minPartySize: number;
  maxPartySize: number;
}

export interface BookReservationInput {
  partySize: number;
  reservedAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  notes?: string;
}

export interface Reservation {
  id: string;
  reservedAt: string;
  partySize: number;
  customerName: string;
  durationMinutes: number;
  status: string;
}

export async function fetchReservationBuckets(slug: string): Promise<ReservationBucket[]> {
  const res = await fetch(`${API_URL}/v1/storefront/${slug}/reservation-buckets`);
  if (!res.ok) throw new Error('Failed to load party sizes');
  const body = (await res.json()) as { buckets: ReservationBucket[] };
  return body.buckets;
}

export async function fetchAvailability(
  slug: string,
  date: string,
  partySize: number,
): Promise<AvailabilityResult> {
  const params = new URLSearchParams({ date, partySize: String(partySize) });
  const res = await fetch(`${API_URL}/v1/storefront/${slug}/availability?${params}`);
  if (!res.ok) throw new Error('Failed to load availability');
  return res.json();
}

export async function bookReservation(slug: string, dto: BookReservationInput): Promise<Reservation> {
  const res = await fetch(`${API_URL}/v1/storefront/${slug}/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dto),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Failed to book reservation');
  }
  return res.json();
}

// ─── Guest reservation self-serve (signed link from email) ──────────────────

export interface GuestReservation {
  id: string;
  partySize: number;
  reservedAt: string;
  durationMinutes: number;
  customerName: string;
  status: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW' | 'SEATED';
  notes: string | null;
}

async function guestReservationFetch<T>(slug: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/v1/storefront/${slug}/reservations/manage${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
    const msg = Array.isArray(body?.message) ? body?.message[0] : body?.message;
    throw new Error(msg || 'Something went wrong');
  }
  return res.json() as Promise<T>;
}

export function fetchGuestReservation(slug: string, token: string): Promise<GuestReservation> {
  return guestReservationFetch(slug, `?t=${encodeURIComponent(token)}`);
}

export function cancelGuestReservation(slug: string, token: string): Promise<GuestReservation> {
  return guestReservationFetch(slug, '/cancel', { method: 'POST', body: JSON.stringify({ t: token }) });
}

export function rescheduleGuestReservation(
  slug: string,
  token: string,
  input: { reservedAt: string; partySize: number },
): Promise<GuestReservation> {
  return guestReservationFetch(slug, '/reschedule', {
    method: 'POST',
    body: JSON.stringify({ t: token, ...input }),
  });
}

// ─── Content clip intake (owner upload page) ────────────────────────────────

export interface IntakeShotRequest {
  id: string;
  slotId: string;
  description: string;
  targetSeconds: number;
  fulfilled: boolean;
}

export interface IntakeState {
  status: string;
  restaurantName: string;
  askMessage: string | null;
  requests: IntakeShotRequest[];
}

async function intakeFetch<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/v1/content/intake${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
    const msg = Array.isArray(body?.message) ? body?.message[0] : body?.message;
    throw new Error(msg || 'Something went wrong');
  }
  return res.json();
}

export function fetchIntakeState(token: string): Promise<IntakeState> {
  return intakeFetch('', token);
}

export function createUploadIntent(token: string, body: { requestId: string; mimeType: string; sizeBytes: number }) {
  return intakeFetch<{ signedUrl: string; path: string }>('/upload-intent', token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function completeUpload(
  token: string,
  body: { requestId: string; path: string; durationSeconds: number; width?: number; height?: number; mimeType: string },
) {
  return intakeFetch<{ clipId: string; slotId: string }>('/complete', token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function finishIntake(token: string) {
  return intakeFetch<{ complete: boolean; missing?: string[] }>('/done', token, { method: 'POST' });
}
