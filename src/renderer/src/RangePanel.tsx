import { useState } from 'react'
import type { StreetResult } from '../../core/analysis.ts'
import { COMBO_COUNT } from '../../core/cards.ts'
import { formatRange, parseRange } from '../../core/notation.ts'
import { emptyRange, topRange, totalWeight, type Range } from '../../core/range.ts'
import { Matrix } from './Matrix.tsx'
import { PercentPicker } from './PercentPicker.tsx'
import { SavedRanges } from './SavedRanges.tsx'
import { combos, percent, share } from './format.ts'
import type { Side } from './side.ts'

interface EditorProps {
  range: Range
  live: Range
  onChange: (range: Range) => void
  current: StreetResult | null
  hoveredBit: number | null
}

interface Props extends EditorProps {
  side: Side
  onSide: (side: Side) => void
}

export function RangePanel({ side, onSide, ...editor }: Props): React.JSX.Element {
  const { range, onChange } = editor
  const total = totalWeight(range)
  return (
    <section className="panel range-panel">
      <header className="panel-head">
        <div className="segmented" role="group" aria-label="Чей диапазон">
          <button aria-pressed={side === 'villain'} onClick={() => onSide('villain')}>
            Оппонент
          </button>
          <button aria-pressed={side === 'hero'} onClick={() => onSide('hero')}>
            Я
          </button>
        </div>
        <span className="muted">
          <strong>{percent(share(total, COMBO_COUNT))}</strong> · {combos(total)} комб.
        </span>
        <button className="quiet" onClick={() => onChange(emptyRange())} disabled={total === 0}>
          Очистить
        </button>
      </header>
      {/* key: у каждой стороны свой черновик текста и положение ползунка. */}
      <RangeEditor key={side} {...editor} />
      <SavedRanges side={side} range={range} onLoad={onChange} />
    </section>
  )
}

function RangeEditor({ range, live, onChange, current, hoveredBit }: EditorProps): React.JSX.Element {
  /** Правка текста поверх диапазона, для которого она начата; null — показывать запись диапазона. */
  const [edit, setEdit] = useState<{ text: string; errors: string[]; range: Range } | null>(null)
  /** Последнее положение ползунка, пока диапазон не изменили иначе. */
  const [slider, setSlider] = useState<{ value: number; range: Range } | null>(null)
  const [weight, setWeight] = useState(1)

  // Диапазон поменяли не текстом — черновик устарел.
  const draft = edit?.range === range ? edit : null

  const commitDraft = (): void => {
    if (!draft) return
    const parsed = parseRange(draft.text)
    if (parsed.errors.length > 0) setEdit({ ...draft, errors: parsed.errors })
    else {
      setEdit(null)
      onChange(parsed.range)
    }
  }
  const moveSlider = (value: number): void => {
    const next = topRange(value)
    setSlider({ value, range: next })
    onChange(next)
  }

  return (
    <>
      <Matrix
        range={range}
        live={live}
        weight={weight}
        onChange={onChange}
        current={current}
        hoveredBit={hoveredBit}
      />
      <PercentPicker
        label="Вес"
        title="С какой частотой рука входит в диапазон"
        groupName="Вес рук"
        customName="Свой вес, %"
        value={weight}
        onChange={setWeight}
      >
        <span className="muted small">Правый клик — масти</span>
      </PercentPicker>

      <label className="slider">
        <span>Топ рук</span>
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={slider?.range === range ? slider.value : share(totalWeight(range), COMBO_COUNT)}
          onChange={(event) => moveSlider(Number(event.target.value))}
        />
      </label>

      <textarea
        className={draft?.errors.length ? 'range-text invalid' : 'range-text'}
        aria-label="Диапазон текстом"
        spellCheck={false}
        rows={2}
        placeholder="Например: QQ+, AKs, A5s-A2s:0.5, AhKh"
        value={draft?.text ?? formatRange(range)}
        onChange={(event) => setEdit({ text: event.target.value, errors: [], range })}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commitDraft()
          } else if (event.key === 'Escape') setEdit(null)
        }}
      />
      {draft && draft.errors.length > 0 && (
        <p className="error" role="alert">
          Не понимаю: {draft.errors.join(', ')}. Исправь или нажми Esc, чтобы вернуть прежний диапазон.
        </p>
      )}
    </>
  )
}
