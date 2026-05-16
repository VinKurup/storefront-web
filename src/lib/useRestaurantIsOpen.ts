import { useQuery } from '@tanstack/react-query'
import { fetchRestaurantIsOpen, type IsOpenResult } from './api'

/**
 * Polls the public is-open endpoint for a restaurant. Re-checks every 60s so a
 * shop that closes while a customer browses can transition mid-session. The
 * server is authoritative; this is for UI state only.
 */
export function useRestaurantIsOpen(restaurantId: string | undefined): IsOpenResult | undefined {
  const { data } = useQuery({
    queryKey: ['restaurant-is-open', restaurantId],
    queryFn: () => fetchRestaurantIsOpen(restaurantId!),
    enabled: !!restaurantId,
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
  return data
}
