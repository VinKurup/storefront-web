import type { IsOpenResult, Restaurant, MenuCategory } from '#/lib/api';
import { OrderFlow } from './OrderFlow';

interface MenuAndCartProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
  isOpenStatus?: IsOpenResult;
}

export function MenuAndCart({ restaurant, categories, isOpenStatus }: MenuAndCartProps) {
  return <OrderFlow restaurant={restaurant} categories={categories} isOpenStatus={isOpenStatus} />;
}
