import { useEffect, useState } from 'react'
import type { Storefront, StorefrontResponse } from './api'

/** iframe → dashboard handshake. */
export const PREVIEW_READY = 'storefront:preview-ready'
/** dashboard → iframe content push. */
export const PREVIEW_UPDATE = 'storefront:preview-update'

export type StorefrontPreviewContent = Partial<
  Pick<Storefront, 'theme' | 'sections' | 'header' | 'footer' | 'seoTitle' | 'seoDescription' | 'faviconUrl'>
>

/** Validate origin + shape; return the pushed content or null. */
export function parsePreviewUpdate(e: MessageEvent, expectedOrigin: string): StorefrontPreviewContent | null {
  if (!expectedOrigin || e.origin !== expectedOrigin) return null
  const data = e.data as { type?: unknown; storefront?: unknown } | null
  if (typeof data !== 'object' || data === null || data.type !== PREVIEW_UPDATE) return null
  if (typeof data.storefront !== 'object' || data.storefront === null) return null
  return data.storefront as StorefrontPreviewContent
}

/**
 * Render data that starts from the token-fetched payload, then live-updates from
 * dashboard postMessage pushes. Posts a ready handshake on mount so the dashboard
 * forwards current state without racing the listener. The iframe never reloads.
 */
export function useLivePreview(initial: StorefrontResponse): StorefrontResponse {
  const [data, setData] = useState(initial)

  // Re-sync if the token-fetched payload changes (e.g. new token / remount).
  useEffect(() => setData(initial), [initial])

  useEffect(() => {
    const expected = import.meta.env.VITE_DASHBOARD_ORIGIN ?? ''
    const onMessage = (e: MessageEvent) => {
      const content = parsePreviewUpdate(e, expected)
      if (!content) return
      setData((prev) => ({ ...prev, storefront: { ...prev.storefront, ...content } }))
    }
    window.addEventListener('message', onMessage)
    window.parent?.postMessage({ type: PREVIEW_READY }, expected || '*')
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return data
}
