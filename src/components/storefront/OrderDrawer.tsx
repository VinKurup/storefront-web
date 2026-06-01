import { useEffect } from 'react'
import type { IsOpenResult, MenuCategory, Restaurant, StorefrontTheme } from '#/lib/api'
import { LazyOrderFlow } from '../LazyOrderFlow'
import { headingFontFamily } from './theme-utils'

interface OrderDrawerProps {
  open: boolean
  onClose: () => void
  restaurant: Restaurant
  categories: MenuCategory[]
  isOpenStatus?: IsOpenResult
  theme?: StorefrontTheme
}

export function OrderDrawer({ open, onClose, restaurant, categories, isOpenStatus, theme }: OrderDrawerProps) {
  const headingFont = headingFontFamily(theme);
  // Lock body scroll while drawer is open so background doesn't scroll under it.
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  // Close on Escape key.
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
        aria-label="Order"
        className={`absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col bg-[var(--color-surface)] shadow-xl transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-white px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-[var(--color-primary)]" style={{ fontFamily: headingFont }}>
              Order from {restaurant.name}
            </h2>
            {restaurant.address && (
              <p className="truncate text-xs text-[var(--color-muted)]">
                Pickup at {restaurant.address}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close order"
            className="ml-4 -mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
          >
            <span className="text-2xl leading-none">×</span>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 md:overflow-hidden">
          {open && <LazyOrderFlow restaurant={restaurant} categories={categories} compact isOpenStatus={isOpenStatus} theme={theme} />}
        </div>
      </aside>
    </div>
  )
}
