import { useState } from 'react'
import type { StreetResult } from '../../core/analysis.ts'
import { COMBO_COUNT } from '../../core/cards.ts'
import { formatRange, parseRange } from '../../core/notation.ts'
import { emptyRange, topRange, totalWeight, type Range } from '../../core/range.ts'
import { Matrix } from './Matrix.tsx'
import { SavedRanges } from './SavedRanges.tsx'
import { combos, percent, share } from './format.ts'

interface Props {
  range: Range
  onChange: (range: Range) => void
  current: StreetResult | null
  hoveredBit: number | null
}

export function RangePanel({ range, onChange, current, hoveredBit }: Props): React.JSX.Element {
  /** Текст, который сейчас правят; null — показывать запись текущего диапазона. */
  const [draft, setDraft] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  /** Последнее положение ползунка, пока диапазон не изменили иначе. */
  const [slider, setSlider] = useState<{ value: number; range: Range } | null>(null)

  const total = totalWeight(range)
  const actualPercent = share(total, COMBO_COUNT)

  const change = (next: Range): void => {
    setDraft(null)
    setErrors([])
    onChange(next)
  }
  const commitDraft = (): void => {
    if (draft === null) return
    const parsed = parseRange(draft)
    if (parsed.errors.length > 0) setErrors(parsed.errors)
    else change(parsed.range)
  }
  const moveSlider = (value: number): void => {
    const next = topRange(value)
    setSlider({ value, range: next })
    change(next)
  }

  return (
    <section className="panel range-panel">
      <header className="panel-head">
        <h2>Диапазон</h2>
        <span className="muted">
          <strong>{percent(actualPercent)}</strong> · {combos(total)} комб.
        </span>
        <button className="quiet" onClick={() => change(emptyRange())} disabled={total === 0}>
          Очистить
        </button>
      </header>

      <Matrix range={range} onChange={change} current={current} hoveredBit={hoveredBit} />

      <label className="slider">
        <span>Топ рук</span>
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={slider?.range === range ? slider.value : actualPercent}
          onChange={(event) => moveSlider(Number(event.target.value))}
        />
      </label>

      <textarea
        className={errors.length > 0 ? 'range-text invalid' : 'range-text'}
        aria-label="Диапазон текстом"
        spellCheck={false}
        rows={2}
        placeholder="Например: QQ+, AKs, A5s-A2s, T9s-65s"
        value={draft ?? formatRange(range)}
        onChange={(event) => {
          setDraft(event.target.value)
          setErrors([])
        }}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commitDraft()
          } else if (event.key === 'Escape') {
            setDraft(null)
            setErrors([])
          }
        }}
      />
      {errors.length > 0 && (
        <p className="error" role="alert">
          Не понимаю: {errors.join(', ')}. Исправь или нажми Esc, чтобы вернуть прежний диапазон.
        </p>
      )}

      <SavedRanges range={range} onLoad={change} />
    </section>
  )
}
