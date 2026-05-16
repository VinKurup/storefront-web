const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

// ─── Types (mirror of courier-web/src/lib/api.ts; trimmed to storefront usage) ──

export type DeliveryOffsetMode = 'PASSTHROUGH' | 'ABSORB_ALL' | 'FIXED_OFFSET' | 'FREE_OVER_THRESHOLD';

export type PaymentMethod = 'ONLINE' | 'IN_STORE';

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
  acceptsReservations: boolean;
  defaultTurnTimeMinutes: number;
  organization?: {
    id: string;
    brandProfile?: Record<string, unknown>;
    assets?: Record<string, unknown>;
    storefront?: Storefront;
  };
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
  headingStyle?: 'editorial' | 'modern' | 'friendly' | 'classic';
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
    | 'faq'
    | 'reservation'
    | 'split_hero'
    | 'full_bleed_banner'
    | 'image_grid'
    | 'carousel';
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
  qty: number;
  modifiers: SelectedModifier[];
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
}

export async function fetchRestaurantIsOpen(restaurantId: string): Promise<IsOpenResult> {
  const res = await fetch(`${API_URL}/v1/restaurants/public/${restaurantId}/is-open`);
  if (!res.ok) throw new Error('Failed to fetch open status');
  return res.json();
}

// ─── Delivery / order ──────────────────────────────────────────────────────

export interface DeliveryQuote {
  available: boolean;
  courierCostInCents: number;
  customerDeliveryLineInCents: number;
  etaMinutes: number;
  distanceKm: number;
  reason?: 'delivery_disabled' | 'out_of_range' | 'courier_unavailable';
}

export async function fetchDeliveryQuote(args: {
  restaurantId: string;
  address: string;
  lat: number;
  lng: number;
  subtotalInCents: number;
  phone: string;
}): Promise<DeliveryQuote> {
  const params = new URLSearchParams({
    restaurantId: args.restaurantId,
    address: args.address,
    lat: String(args.lat),
    lng: String(args.lng),
    subtotalInCents: String(args.subtotalInCents),
    phone: args.phone,
  });
  const res = await fetch(`${API_URL}/v1/delivery/quote?${params}`);
  if (!res.ok) throw new Error('Failed to get delivery quote');
  return res.json();
}

export interface CheckoutRequest {
  restaurantId: string;
  type?: 'DELIVERY' | 'PICKUP' | 'DINE_IN';
  paymentMethod: PaymentMethod;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: Array<{
    menuItemId?: string;
    name: string;
    quantity: number;
    unitPriceInCents: number;
    modifiers?: Array<{
      modifierId?: string;
      name: string;
      priceInCents: number;
      quantity?: number;
    }>;
  }>;
  subtotalInCents: number;
  taxInCents: number;
  totalInCents: number;
  notes?: string;
}

export type CheckoutResponse =
  | { orderId: string; paymentMethod: 'IN_STORE' }
  | { orderId: string; paymentMethod: 'ONLINE'; clientSecret: string; paymentIntentId: string };

export async function checkout(req: CheckoutRequest, shopperToken?: string | null): Promise<CheckoutResponse> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (shopperToken) headers.Authorization = `Bearer ${shopperToken}`;
  const res = await fetch(`${API_URL}/v1/payments/checkout`, {
    method: 'POST',
    headers,
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? 'Failed to start checkout');
  }
  return res.json();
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

export interface BookReservationInput {
  partySize: number;
  reservedAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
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
