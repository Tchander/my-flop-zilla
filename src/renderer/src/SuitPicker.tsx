import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { COMBO_HI, COMBO_LO, cardLabel, suitOf } from '../../core/cards.ts'
import { CELL_COMBOS, CELL_NAMES, type Range } from '../../core/range.ts'
import { percent } from './format.ts'

interface Props {
  cell: number
  /** Точка окна, рядом с которой открыть. */
  anchor: { x: number; y: number }
  range: Range
  weight: number
  onChange: (range: Range) => void
  onClose: () => void
}

/** Выбор отдельных комбинаций одной клетки матрицы. */
export function SuitPicker({ cell, anchor, range, weight, onChange, onClose }: Props): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState(anchor)
  const combos = [...CELL_COMBOS[cell]].sort(
    (a, b) => suitOf(COMBO_HI[b]) - suitOf(COMBO_HI[a]) || suitOf(COMBO_LO[b]) - suitOf(COMBO_LO[a])
  )

  useLayoutEffect(() => {
    const { width, height } = box.current!.getBoundingClientRect()
    setPosition({
      x: Math.min(anchor.x, window.innerWidth - width - 8),
      y: Math.min(anchor.y, window.innerHeight - height - 8)
    })
  }, [anchor])

  useEffect(() => {
    const outside = (event: PointerEvent): void => {
      if (!box.current?.contains(event.target as Node)) onClose()
    }
    const escape = (event: KeyboardEvent): void => void (event.key === 'Escape' && onClose())
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape)
    }
  }, [onClose])

  const set = (targets: number[], value: number): void => {
    const next = range.slice()
    for (const combo of targets) next[combo] = value
    onChange(next)
  }

  return (
    <div
      ref={box}
      className="suit-picker"
      role="dialog"
      aria-label={`Масти ${CELL_NAMES[cell]}`}
      style={{ left: position.x, top: position.y }}
    >
      <header>
        <strong>{CELL_NAMES[cell]}</strong>
        <button className="quiet" onClick={() => set(combos, weight)}>
          Все
        </button>
        <button className="quiet" onClick={() => set(combos, 0)}>
          Никакие
        </button>
      </header>
      <div className="suit-grid" style={{ gridTemplateColumns: `repeat(${combos.length === 12 ? 3 : 2}, auto)` }}>
        {combos.map((combo) => {
          const current = range[combo]
          return (
            <button
              key={combo}
              aria-pressed={current > 0}
              onClick={() => set([combo], current === weight ? 0 : weight)}
            >
              {[COMBO_HI[combo], COMBO_LO[combo]].map((card) => (
                <span key={card} className={`tint-${suitOf(card)}`}>
                  {cardLabel(card)}
                </span>
              ))}
              {current > 0 && current < 1 && <small>{percent(current * 100)}</small>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
