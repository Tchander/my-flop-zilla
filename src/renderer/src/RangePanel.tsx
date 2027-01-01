import { useState } from 'react'
import type { StreetResult } from '../../core/analysis.ts'
import { COMBO_COUNT } from '../../core/cards.ts'
import type { Chart } from '../../core/chart.ts'
import { emptyRange, topRange, totalWeight, type Range } from '../../core/range.ts'
import { Matrix } from './Matrix.tsx'
import { PercentPicker } from './PercentPicker.tsx'
import { RangeText } from './RangeText.tsx'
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
  charts: Chart[]
  side: Side
  onSide: (side: Side) => void
}

export function RangePanel({ charts, side, onSide, ...editor }: Props): React.JSX.Element {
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
      <SavedRanges charts={charts} side={side} range={range} onLoad={onChange} />
    </section>
  )
}

function RangeEditor({ range, live, onChange, current, hoveredBit }: EditorProps): React.JSX.Element {
  /** Последнее положение ползунка, пока диапазон не изменили иначе. */
  const [slider, setSlider] = useState<{ value: number; range: Range } | null>(null)
  const [weight, setWeight] = useState(1)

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

      <RangeText label="Диапазон текстом" range={range} onChange={onChange} />
    </>
  )
}
