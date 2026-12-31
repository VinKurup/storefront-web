import { useQuery } from '@tanstack/react-query'
import { fetchRestaurantIsOpen, type IsOpenResult } from './api'

/**
 * Polls the public is-open endpoint for a restaurant. Re-checks every 30s so a
 * shop that closes, or a dish that runs out, shows while a customer browses. The
 * server is authoritative; this is for UI state only.
 */
export function useRestaurantIsOpen(restaurantId: string | undefined): IsOpenResult | undefined {
  const { data } = useQuery({
    queryKey: ['restaurant-is-open', restaurantId],
    queryFn: () => fetchRestaurantIsOpen(restaurantId!),
    enabled: !!restaurantId,
    refetchInterval: 30_000,
    staleTime: 15_000,
  })
  return data
}
