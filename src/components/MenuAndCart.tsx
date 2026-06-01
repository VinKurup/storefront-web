import type { IsOpenResult, Restaurant, MenuCategory, StorefrontTheme } from '#/lib/api';
import { LazyOrderFlow } from './LazyOrderFlow';

interface MenuAndCartProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
  isOpenStatus?: IsOpenResult;
  theme?: StorefrontTheme;
  /** Optional promo code from `/menu?promo=CODE` deep link. Prefilled into the
   *  coupon input and auto-applied once the cart has items. */
  pendingPromoCode?: string;
}

export function MenuAndCart({
  restaurant,
  categories,
  isOpenStatus,
  theme,
  pendingPromoCode,
}: MenuAndCartProps) {
  return (
    <LazyOrderFlow
      restaurant={restaurant}
      categories={categories}
      isOpenStatus={isOpenStatus}
      theme={theme}
      pendingPromoCode={pendingPromoCode}
    />
  );
}
