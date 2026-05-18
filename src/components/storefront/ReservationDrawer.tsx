import { useEffect } from 'react'
import type { Restaurant, StorefrontTheme } from '#/lib/api'
import { ReservationFlow } from './ReservationFlow'
import { headingFontFamily } from './theme-utils'

interface ReservationDrawerProps {
  open: boolean
  onClose: () => void
  restaurant: Restaurant
  theme?: StorefrontTheme
}

/**
 * Right-side slide-out for the reservation booking flow. Mirrors OrderDrawer's
 * shell (backdrop, panel transform, body-scroll lock, Escape-to-close) so the
 * two drawers feel like the same surface to customers. ReservationFlow is
 * mounted only while open so each open starts at a fresh `pick` step.
 */
export function ReservationDrawer({ open, onClose, restaurant, theme }: ReservationDrawerProps) {
  const headingFont = headingFontFamily(theme);
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <aside
        role="dialog"
        aria-label="Reserve a table"
        className={`absolute left-0 top-0 flex h-full w-full max-w-md flex-col bg-[var(--color-surface)] shadow-xl transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-white px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-[var(--color-primary)]" style={{ fontFamily: headingFont }}>
              Reserve a Table
            </h2>
            <p className="truncate text-xs text-[var(--color-muted)]">{restaurant.name}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close reservation"
            className="ml-4 -mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
          >
            <span className="text-2xl leading-none">×</span>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">
          {open && <ReservationFlow slug={restaurant.slug} restaurantName={restaurant.name} onClose={onClose} theme={theme} />}
        </div>
      </aside>
    </div>
  )
}
