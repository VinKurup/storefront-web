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
    | 'image_grid';
  props: Record<string, unknown>;
}

export type StorefrontMode = 'full' | 'ordering_only';

export interface Storefront {
  id: string;
  subdomain: string;
  customDomain?: string;
  theme?: StorefrontTheme;
  sections?: StorefrontSection[];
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
