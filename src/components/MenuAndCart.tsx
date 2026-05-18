import type { IsOpenResult, Restaurant, MenuCategory, StorefrontTheme } from '#/lib/api';
import { OrderFlow } from './OrderFlow';

interface MenuAndCartProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
  isOpenStatus?: IsOpenResult;
  theme?: StorefrontTheme;
}

export function MenuAndCart({ restaurant, categories, isOpenStatus, theme }: MenuAndCartProps) {
  return <OrderFlow restaurant={restaurant} categories={categories} isOpenStatus={isOpenStatus} theme={theme} />;
}
