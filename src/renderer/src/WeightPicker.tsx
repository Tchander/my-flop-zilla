import { useState } from 'react'

const PRESETS = [100, 75, 50, 25]

interface Props {
  /** От 0 до 1. */
  weight: number
  onChange: (weight: number) => void
}

/** Вес, с которым клик по матрице добавляет руки. */
export function WeightPicker({ weight, onChange }: Props): React.JSX.Element {
  const value = Math.round(weight * 100)
  const [text, setText] = useState<string | null>(null)

  return (
    <div className="weight">
      <span title="С какой частотой рука входит в диапазон">Вес</span>
      <div className="segmented" role="group" aria-label="Вес рук">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            aria-pressed={value === preset}
            onClick={() => {
              setText(null)
              onChange(preset / 100)
            }}
          >
            {preset}%
          </button>
        ))}
      </div>
      <input
        inputMode="numeric"
        aria-label="Свой вес, %"
        value={text ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, 3)
          setText(digits)
          const parsed = Number(digits)
          if (parsed >= 1 && parsed <= 100) onChange(parsed / 100)
        }}
        onBlur={() => setText(null)}
      />
      <span className="muted small">Правый клик — масти</span>
    </div>
  )
}
