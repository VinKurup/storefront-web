import { useState } from 'react'

export interface ReviewFormValues {
  rating: number
  text: string
}

interface ReviewFormProps {
  onSubmit: (values: ReviewFormValues) => void
  submitting: boolean
  primaryColor?: string
}

export function ReviewForm({ onSubmit, submitting, primaryColor }: ReviewFormProps) {
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [text, setText] = useState('')

  const accent = primaryColor ?? '#1A1A1A'
  const canSubmit = rating >= 1 && text.trim().length > 0 && !submitting

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    onSubmit({ rating, text: text.trim() })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= (hover || rating)
          return (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
              aria-checked={rating === n}
              role="radio"
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              className="text-3xl leading-none transition-transform hover:scale-110 focus:outline-none"
              style={{ color: active ? accent : '#D4D4D8' }}
            >
              ★
            </button>
          )
        })}
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
        rows={5}
        placeholder="How was your order?"
        className="w-full resize-none rounded-lg border border-[var(--color-border)] p-3 text-sm focus:border-current focus:outline-none"
      />

      <button
        type="submit"
        disabled={!canSubmit}
        className="self-start rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        style={{ backgroundColor: accent }}
      >
        {submitting ? 'Submitting…' : 'Submit review'}
      </button>
    </form>
  )
}
