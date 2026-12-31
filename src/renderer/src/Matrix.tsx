import { useEffect, useMemo, useRef } from 'react'
import type { StreetResult } from '../../core/analysis.ts'
import { CELL_COMBOS, CELL_NAMES, setCell, weightByCell, type Range } from '../../core/range.ts'
import { combos } from './format.ts'

interface Props {
  range: Range
  onChange: (range: Range) => void
  current: StreetResult | null
  hoveredBit: number | null
}

export function Matrix({ range, onChange, current, hoveredBit }: Props): React.JSX.Element {
  /** Вес, которым рисует мышь, пока зажата кнопка. */
  const brush = useRef<number | null>(null)
  useEffect(() => {
    const stop = (): void => void (brush.current = null)
    window.addEventListener('pointerup', stop)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('blur', stop)
    }
  }, [])

  const selected = useMemo(() => weightByCell(range), [range])
  /** Что заливать ярко: подсвеченную категорию или руки, оставшиеся на улице. */
  const bright = useMemo(() => {
    if (!current) return selected
    if (hoveredBit === null) return weightByCell(current.passing)
    return weightByCell(
      current.incoming.map((weight, combo) => (current.masks[combo] & (1 << hoveredBit) ? weight : 0))
    )
  }, [current, hoveredBit, selected])

  const paint = (cell: number): void => {
    if (brush.current === null || selected[cell] === brush.current * CELL_COMBOS[cell].length) return
    const next = range.slice()
    setCell(next, cell, brush.current)
    onChange(next)
  }

  return (
    <div className={hoveredBit !== null && current ? 'matrix highlighting' : 'matrix'}>
      {CELL_NAMES.map((name, cell) => {
        const size = CELL_COMBOS[cell].length
        const style = {
          '--bright': `${(bright[cell] / size) * 100}%`,
          '--chosen': `${(selected[cell] / size) * 100}%`
        } as React.CSSProperties
        return (
          <div
            key={name}
            className={selected[cell] > 0 ? 'cell chosen' : 'cell'}
            style={style}
            title={
              current && selected[cell] > 0
                ? `${name}: ${combos(bright[cell])} из ${combos(selected[cell])} комб.`
                : name
            }
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.preventDefault()
              event.currentTarget.releasePointerCapture(event.pointerId)
              brush.current = selected[cell] === size ? 0 : 1
              paint(cell)
            }}
            onPointerEnter={() => paint(cell)}
          >
            {name}
          </div>
        )
      })}
    </div>
  )
}
