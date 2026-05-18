import { useState } from 'react'
import { formatPrice } from '#/lib/api'
import type { MenuItem, SelectedModifier, ModifierGroup, StorefrontTheme } from '#/lib/api'
import { headingFontFamily } from './storefront/theme-utils'

interface ModifierModalProps {
  item: MenuItem
  onAdd: (modifiers: SelectedModifier[]) => void
  onClose: () => void
  theme?: StorefrontTheme
}

export function ModifierModal({ item, onAdd, onClose, theme }: ModifierModalProps) {
  const themeHeadingFont = headingFontFamily(theme)
  // Initialize selections: pre-select defaults
  const [selections, setSelections] = useState<Record<string, Set<string>>>(() => {
    const initial: Record<string, Set<string>> = {}
    for (const { group } of item.modifierGroups) {
      const defaults = new Set(
        group.modifiers.filter((m) => m.isDefault).map((m) => m.id),
      )
      initial[group.id] = defaults
    }
    return initial
  })

  const [errors, setErrors] = useState<Record<string, string>>({})

  const toggleModifier = (group: ModifierGroup, modifierId: string) => {
    setSelections((prev) => {
      const current = new Set(prev[group.id] ?? [])

      if (group.maxSelections === 1) {
        // Radio behavior — replace selection
        return { ...prev, [group.id]: new Set([modifierId]) }
      }

      // Checkbox behavior — toggle
      if (current.has(modifierId)) {
        current.delete(modifierId)
      } else if (current.size < group.maxSelections) {
        current.add(modifierId)
      }
      return { ...prev, [group.id]: current }
    })

    // Clear error for this group when user makes a selection
    setErrors((prev) => {
      const next = { ...prev }
      delete next[group.id]
      return next
    })
  }

  const handleAdd = () => {
    // Validate min selections
    const newErrors: Record<string, string> = {}
    for (const { group } of item.modifierGroups) {
      const selected = selections[group.id]?.size ?? 0
      if (selected < group.minSelections) {
        newErrors[group.id] =
          group.minSelections === 1
            ? 'Please make a selection'
            : `Please select at least ${group.minSelections}`
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }

    // Build selected modifiers list
    const selected: SelectedModifier[] = []
    for (const { group } of item.modifierGroups) {
      const selectedIds = selections[group.id] ?? new Set()
      for (const modifier of group.modifiers) {
        if (selectedIds.has(modifier.id)) {
          selected.push({
            modifierId: modifier.id,
            name: modifier.name,
            priceInCents: modifier.priceInCents,
            quantity: 1,
          })
        }
      }
    }

    onAdd(selected)
  }

  // Calculate total with selected modifiers
  const modifierTotal = Object.entries(selections).reduce((sum, [groupId, ids]) => {
    const group = item.modifierGroups.find((g) => g.group.id === groupId)?.group
    if (!group) return sum
    return (
      sum +
      group.modifiers
        .filter((m) => ids.has(m.id))
        .reduce((s, m) => s + m.priceInCents, 0)
    )
  }, 0)
  const totalCents = item.priceInCents + modifierTotal

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="mx-4 max-h-[80vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold text-[var(--color-primary)]" style={{ fontFamily: themeHeadingFont }}>{item.name}</h2>
            {item.description && (
              <p className="mt-1 text-sm text-[var(--color-muted)]">{item.description}</p>
            )}
          </div>
          <button onClick={onClose} className="text-2xl text-gray-400 hover:text-gray-600">
            ×
          </button>
        </div>

        {/* Modifier groups */}
        <div className="space-y-5">
          {item.modifierGroups.map(({ group }) => (
            <div key={group.id}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold text-[var(--color-primary)]">{group.name}</h3>
                <span className="text-xs text-[var(--color-muted)]">
                  {group.minSelections > 0 ? 'Required' : 'Optional'}
                  {group.maxSelections > 1 && ` · Up to ${group.maxSelections}`}
                </span>
              </div>
              {group.description && (
                <p className="mb-2 text-xs text-[var(--color-muted)]">{group.description}</p>
              )}
              <div className="space-y-1">
                {group.modifiers.map((modifier) => {
                  const isSelected = selections[group.id]?.has(modifier.id) ?? false
                  const isRadio = group.maxSelections === 1

                  return (
                    <button
                      key={modifier.id}
                      type="button"
                      onClick={() => toggleModifier(group, modifier.id)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition ${
                        isSelected
                          ? 'border-[var(--color-primary)] bg-gray-50'
                          : 'border-[var(--color-border)] hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {/* Radio / Checkbox indicator */}
                        <div
                          className={`flex h-4 w-4 items-center justify-center ${
                            isRadio ? 'rounded-full' : 'rounded'
                          } border ${
                            isSelected
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
                              : 'border-gray-300'
                          }`}
                        >
                          {isSelected && (
                            <div className={`${isRadio ? 'h-1.5 w-1.5 rounded-full' : 'h-2 w-2 rounded-sm'} bg-white`} />
                          )}
                        </div>
                        <span className="text-[var(--color-primary)]">{modifier.name}</span>
                      </div>
                      {modifier.priceInCents > 0 && (
                        <span className="text-[var(--color-muted)]">+{formatPrice(modifier.priceInCents)}</span>
                      )}
                    </button>
                  )
                })}
              </div>
              {errors[group.id] && (
                <p className="mt-1 text-xs text-red-500">{errors[group.id]}</p>
              )}
            </div>
          ))}
        </div>

        {/* Add to cart button */}
        <button
          onClick={handleAdd}
          className="mt-6 w-full rounded bg-[var(--color-primary)] py-3 text-sm font-semibold text-white transition hover:bg-gray-800"
        >
          Add to order — {formatPrice(totalCents)}
        </button>
      </div>
    </div>
  )
}
