import { useEffect, useMemo, useState } from 'react'
import type { IsOpenResult, MenuCategory, MenuItem, Restaurant, StorefrontTheme } from '#/lib/api'
import { formatPrice } from '#/lib/api'
import { categoryAnchorId } from '#/lib/category-slug'
import { isCategoryAvailableNow } from '#/lib/menu-availability'
import { formatReopens } from './formatReopens'
import {
  borderRadiusClass,
  bodyFontFamily,
  headingFontFamily,
  sectionPadding,
  typographyClass,
} from './theme-utils'

export type MenuCategoryNav = 'tabs' | 'dropdown' | 'sidebar' | 'sections'

export interface MenuDisplayProps {
  restaurant: Restaurant
  categories: MenuCategory[]
  theme?: StorefrontTheme
  /** Section-level props authored by the storefront agent. */
  sectionProps?: {
    categoryNav?: MenuCategoryNav
    heading?: string
    subheading?: string
    /** Optional allowlist of category IDs to show; if absent, show all available. */
    categoryFilter?: string[]
    /** Override copy for the "Order Online" CTA. */
    ctaLabel?: string
  }
  /** Invoked when the customer taps the section-level "Order Online" CTA. */
  onOrderClick: () => void
  /** When supplied and closed, replaces the order CTAs with a "Closed — reopens X" pill. */
  isOpenStatus?: IsOpenResult
}

type RenderMode = 'image-forward' | 'mixed' | 'typographic'

function pickRenderMode(items: MenuItem[]): RenderMode {
  if (items.length === 0) return 'typographic'
  const withImages = items.filter((it) => !!it.imageUrl).length
  const coverage = withImages / items.length
  if (coverage >= 0.7) return 'image-forward'
  if (coverage >= 0.3) return 'mixed'
  return 'typographic'
}

function defaultNav(categoryCount: number): MenuCategoryNav {
  // 6 fits as tabs on most viewports; beyond that, dropdown scales.
  return categoryCount > 6 ? 'dropdown' : 'tabs'
}

export function MenuDisplay({
  restaurant,
  categories,
  theme,
  sectionProps,
  onOrderClick,
  isOpenStatus,
}: MenuDisplayProps) {
  const isClosed = isOpenStatus ? !isOpenStatus.isOpen : false
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(interval)
  }, [])

  const visibleCategories = useMemo(() => {
    const timeFiltered = categories.filter((c) =>
      isCategoryAvailableNow(c, restaurant.timezone, now),
    )
    if (!sectionProps?.categoryFilter?.length) return timeFiltered
    const allow = new Set(sectionProps.categoryFilter)
    return timeFiltered.filter((c) => allow.has(c.id))
  }, [categories, restaurant.timezone, now, sectionProps?.categoryFilter])

  const navMode: MenuCategoryNav =
    sectionProps?.categoryNav ?? defaultNav(visibleCategories.length)

  const [activeId, setActiveId] = useState<string | null>(null)
  // Reset active if the active category disappears (e.g. time window closed).
  useEffect(() => {
    if (activeId && !visibleCategories.some((c) => c.id === activeId)) {
      setActiveId(null)
    }
  }, [visibleCategories, activeId])

  const headingFont = headingFontFamily(theme)
  const bodyFont = bodyFontFamily(theme)
  const ctaLabel = sectionProps?.ctaLabel ?? 'Order Online'

  // For tabs/dropdown/sidebar nav, render only the selected category (or first
  // visible). For `sections` mode, render all categories stacked.
  const categoriesToRender =
    navMode === 'sections'
      ? visibleCategories
      : activeId
        ? visibleCategories.filter((c) => c.id === activeId)
        : visibleCategories.slice(0, 1)

  const selectedId = activeId ?? visibleCategories[0]?.id ?? null

  return (
    <section className={`${sectionPadding(theme)}`}>
      <div className="mx-auto max-w-6xl">
        {(sectionProps?.heading || sectionProps?.subheading) && (
          <div className="mb-8 text-center">
            {sectionProps.heading && (
              <h2
                className={`${typographyClass('sectionHeading', theme)} text-[var(--color-primary)]`}
                style={{ fontFamily: headingFont }}
              >
                {sectionProps.heading}
              </h2>
            )}
            {sectionProps.subheading && (
              <p
                className={`mt-2 ${typographyClass('subtitle', theme)} text-[var(--color-muted)]`}
                style={{ fontFamily: bodyFont }}
              >
                {sectionProps.subheading}
              </p>
            )}
          </div>
        )}

        {visibleCategories.length === 0 ? (
          <p
            className="py-12 text-center text-[var(--color-muted)]"
            style={{ fontFamily: bodyFont }}
          >
            No menu items available right now.
          </p>
        ) : (
          <>
            <OrderCta
              label={ctaLabel}
              onClick={onOrderClick}
              theme={theme}
              placement="top"
              closedStatus={isClosed ? isOpenStatus : undefined}
              timezone={restaurant.timezone}
            />

            {navMode === 'sidebar' ? (
              <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
                <SidebarNav
                  categories={visibleCategories}
                  selectedId={selectedId}
                  onSelect={setActiveId}
                  theme={theme}
                />
                <div>
                  {categoriesToRender.map((cat) => (
                    <CategoryBlock key={cat.id} category={cat} theme={theme} />
                  ))}
                </div>
              </div>
            ) : (
              <>
                {navMode === 'tabs' && (
                  <TabsNav
                    categories={visibleCategories}
                    selectedId={selectedId}
                    onSelect={setActiveId}
                    theme={theme}
                  />
                )}
                {navMode === 'dropdown' && (
                  <DropdownNav
                    categories={visibleCategories}
                    selectedId={selectedId}
                    onSelect={setActiveId}
                    theme={theme}
                  />
                )}
                {categoriesToRender.map((cat) => (
                  <CategoryBlock key={cat.id} category={cat} theme={theme} />
                ))}
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
}

interface NavProps {
  categories: MenuCategory[]
  selectedId: string | null
  onSelect: (id: string) => void
  theme?: StorefrontTheme
}

function TabsNav({ categories, selectedId, onSelect, theme }: NavProps) {
  const headingFont = headingFontFamily(theme)
  return (
    <div className="mb-8 border-b border-[var(--color-border)]">
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {categories.map((cat) => {
          const active = cat.id === selectedId
          return (
            <button
              key={cat.id}
              onClick={() => onSelect(cat.id)}
              className={`relative py-3 text-sm font-semibold uppercase tracking-wide transition ${
                active
                  ? 'text-[var(--color-primary)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-primary)]'
              }`}
              style={{ fontFamily: headingFont }}
            >
              {cat.name}
              {active && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--color-primary)]" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function DropdownNav({ categories, selectedId, onSelect, theme }: NavProps) {
  const headingFont = headingFontFamily(theme)
  const radius = borderRadiusClass(theme)
  return (
    <div className="mb-8 flex justify-center">
      <label className="inline-flex items-center gap-3">
        <span
          className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]"
          style={{ fontFamily: headingFont }}
        >
          Browse
        </span>
        <select
          value={selectedId ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          className={`${radius} border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--color-primary)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]`}
          style={{ fontFamily: headingFont }}
        >
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function SidebarNav({ categories, selectedId, onSelect, theme }: NavProps) {
  const headingFont = headingFontFamily(theme)
  return (
    <>
      {/* Desktop sidebar */}
      <nav className="hidden lg:block">
        <ul className="space-y-1">
          {categories.map((cat) => {
            const active = cat.id === selectedId
            return (
              <li key={cat.id}>
                <button
                  onClick={() => onSelect(cat.id)}
                  className={`block w-full text-left px-3 py-2 text-sm font-semibold transition ${
                    active
                      ? 'border-l-2 border-[var(--color-primary)] bg-[var(--color-surface)] text-[var(--color-primary)]'
                      : 'border-l-2 border-transparent text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                  }`}
                  style={{ fontFamily: headingFont }}
                >
                  {cat.name}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      {/* Mobile fallback: dropdown */}
      <div className="lg:hidden">
        <DropdownNav
          categories={categories}
          selectedId={selectedId}
          onSelect={onSelect}
          theme={theme}
        />
      </div>
    </>
  )
}

interface CategoryBlockProps {
  category: MenuCategory
  theme?: StorefrontTheme
}

function CategoryBlock({ category, theme }: CategoryBlockProps) {
  const items = category.items.map((entry) => entry.item)
  const mode = pickRenderMode(items)
  const headingFont = headingFontFamily(theme)
  const bodyFont = bodyFontFamily(theme)

  return (
    <div id={categoryAnchorId(category.name)} className="mb-12 scroll-mt-24">
      <div className="mb-6 border-b border-[var(--color-border)] pb-3">
        <h3
          className={`${typographyClass('sectionHeading', theme)} text-[var(--color-primary)]`}
          style={{ fontFamily: headingFont }}
        >
          {category.name}
        </h3>
        {category.description && (
          <p
            className={`mt-1 ${typographyClass('caption', theme)} text-[var(--color-muted)]`}
            style={{ fontFamily: bodyFont }}
          >
            {category.description}
          </p>
        )}
      </div>

      {items.length === 0 ? (
        <p
          className="text-sm text-[var(--color-muted)]"
          style={{ fontFamily: bodyFont }}
        >
          No items in this section.
        </p>
      ) : mode === 'image-forward' ? (
        <ImageForwardGrid items={items} theme={theme} />
      ) : mode === 'mixed' ? (
        <MixedGrid items={items} theme={theme} />
      ) : (
        <TypographicList items={items} theme={theme} />
      )}
    </div>
  )
}

interface ItemsProps {
  items: MenuItem[]
  theme?: StorefrontTheme
}

function ImageForwardGrid({ items, theme }: ItemsProps) {
  const radius = borderRadiusClass(theme)
  const headingFont = headingFontFamily(theme)
  const bodyFont = bodyFontFamily(theme)
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <article key={item.id} className="flex flex-col">
          <div className={`${radius} mb-3 aspect-[4/3] overflow-hidden bg-[var(--color-surface)]`}>
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <TypographicImagePlaceholder name={item.name} theme={theme} />
            )}
          </div>
          <h4
            className={`${typographyClass('subheading', theme)} text-[var(--color-primary)]`}
            style={{ fontFamily: headingFont }}
          >
            {item.name}
          </h4>
          {item.description && (
            <p
              className={`mt-1 ${typographyClass('caption', theme)} line-clamp-3 text-[var(--color-muted)]`}
              style={{ fontFamily: bodyFont }}
            >
              {item.description}
            </p>
          )}
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className="font-semibold text-[var(--color-primary)]"
              style={{ fontFamily: headingFont }}
            >
              {formatPrice(item.priceInCents)}
            </span>
            {item.compareAtPriceInCents && (
              <span className="text-sm text-[var(--color-muted)] line-through">
                {formatPrice(item.compareAtPriceInCents)}
              </span>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}

function MixedGrid({ items, theme }: ItemsProps) {
  const radius = borderRadiusClass(theme)
  const headingFont = headingFontFamily(theme)
  const bodyFont = bodyFontFamily(theme)
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {items.map((item) => (
        <article
          key={item.id}
          className={`${radius} flex gap-4 border border-[var(--color-border)] bg-white p-4`}
        >
          <div
            className={`${radius} h-24 w-24 shrink-0 overflow-hidden bg-[var(--color-accent)]`}
          >
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <TypographicImagePlaceholder name={item.name} theme={theme} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h4
              className={`${typographyClass('subheading', theme)} truncate text-[var(--color-primary)]`}
              style={{ fontFamily: headingFont }}
            >
              {item.name}
            </h4>
            {item.description && (
              <p
                className={`mt-1 ${typographyClass('caption', theme)} line-clamp-2 text-[var(--color-muted)]`}
                style={{ fontFamily: bodyFont }}
              >
                {item.description}
              </p>
            )}
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className="font-semibold text-[var(--color-primary)]"
                style={{ fontFamily: headingFont }}
              >
                {formatPrice(item.priceInCents)}
              </span>
              {item.compareAtPriceInCents && (
                <span className="text-xs text-[var(--color-muted)] line-through">
                  {formatPrice(item.compareAtPriceInCents)}
                </span>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}

function TypographicList({ items, theme }: ItemsProps) {
  const headingFont = headingFontFamily(theme)
  const bodyFont = bodyFontFamily(theme)
  return (
    <ul className="divide-y divide-[var(--color-border)]">
      {items.map((item) => (
        <li key={item.id} className="py-4">
          <div className="flex items-baseline gap-3">
            <h4
              className={`${typographyClass('subheading', theme)} flex-1 text-[var(--color-primary)]`}
              style={{ fontFamily: headingFont }}
            >
              {item.name}
            </h4>
            <span
              aria-hidden="true"
              className="flex-1 border-b border-dotted border-[var(--color-border)]"
            />
            <span
              className="font-semibold text-[var(--color-primary)]"
              style={{ fontFamily: headingFont }}
            >
              {formatPrice(item.priceInCents)}
            </span>
          </div>
          {item.description && (
            <p
              className={`mt-1 ${typographyClass('caption', theme)} text-[var(--color-muted)]`}
              style={{ fontFamily: bodyFont }}
            >
              {item.description}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

function TypographicImagePlaceholder({
  name,
  theme,
}: {
  name: string
  theme?: StorefrontTheme
}) {
  const headingFont = headingFontFamily(theme)
  // First letter of each word, max 2 — a tasteful monogram on the accent block.
  const monogram = name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div
      className="flex h-full w-full items-center justify-center bg-[var(--color-accent)] text-[var(--color-primary)]"
      style={{ fontFamily: headingFont }}
      aria-hidden="true"
    >
      <span className="text-2xl font-bold tracking-wide">{monogram}</span>
    </div>
  )
}

interface OrderCtaProps {
  label: string
  onClick: () => void
  theme?: StorefrontTheme
  placement: 'top' | 'bottom'
  /** When provided, the CTA renders as a "Closed — reopens X" pill instead of a button. */
  closedStatus?: IsOpenResult
  /** Restaurant's IANA timezone, for the "reopens X" label. */
  timezone: string
}

function OrderCta({ label, onClick, theme, placement, closedStatus, timezone }: OrderCtaProps) {
  const radius = borderRadiusClass(theme)
  const headingFont = headingFontFamily(theme)
  const wrapperClass = `flex justify-center ${placement === 'top' ? 'mb-8' : 'mt-10'}`

  if (closedStatus) {
    const reopens = formatReopens(closedStatus.opensAt, timezone)
    const reasonPart = closedStatus.reason ? ` — ${closedStatus.reason}` : ''
    const reopensPart = reopens ? ` · reopens ${reopens}` : ''
    return (
      <div className={wrapperClass}>
        <div
          className={`${radius} flex flex-col items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-3 text-center text-sm text-[var(--color-muted)]`}
          style={{ fontFamily: headingFont }}
          aria-disabled="true"
        >
          <span className="font-semibold uppercase tracking-wide text-[var(--color-primary)]">
            Closed right now
          </span>
          {(reasonPart || reopensPart) && (
            <span className="text-xs normal-case">{`${reasonPart}${reopensPart}`.replace(/^ — /, '')}</span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className={wrapperClass}>
      <button
        onClick={onClick}
        className={`${radius} bg-[var(--color-primary)] px-8 py-3 text-sm font-semibold uppercase tracking-wide text-white transition hover:opacity-90`}
        style={{ fontFamily: headingFont }}
      >
        {label}
      </button>
    </div>
  )
}
