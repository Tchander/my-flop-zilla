import { useState } from 'react'

const PRESETS = [100, 75, 50, 25]

interface Props {
  label: string
  /** Пояснение во всплывающей подсказке. */
  title: string
  /** Имена для чтения с экрана: группы кнопок и поля своего значения. */
  groupName: string
  customName: string
  /** От 0 до 1. */
  value: number
  onChange: (value: number) => void
  children?: React.ReactNode
}

/** Выбор доли: четыре готовых значения или любое своё от 1 до 100%. */
export function PercentPicker(props: Props): React.JSX.Element {
  const { label, title, groupName, customName, value, onChange, children } = props
  const percent = Math.round(value * 100)
  const [text, setText] = useState<string | null>(null)

  return (
    <div className="percent-picker">
      <span title={title}>{label}</span>
      <div className="segmented" role="group" aria-label={groupName}>
        {PRESETS.map((preset) => (
          <button
            key={preset}
            aria-pressed={percent === preset}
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
        aria-label={customName}
        value={text ?? String(percent)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, 3)
          setText(digits)
          const parsed = Number(digits)
          if (parsed >= 1 && parsed <= 100) onChange(parsed / 100)
        }}
        onBlur={() => setText(null)}
      />
      {children}
    </div>
  )
}
