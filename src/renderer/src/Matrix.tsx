import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GROUPS, type StreetResult } from '../../core/analysis.ts'
import { CELL_COMBOS, CELL_NAMES, setCell, weightByCell, type Range } from '../../core/range.ts'
import { SuitPicker } from './SuitPicker.tsx'
import { combos } from './format.ts'

interface Props {
  range: Range
  /** Тот же диапазон без комбинаций, занятых известными картами. */
  live: Range
  /** Вес, который ставит клик, от 0 до 1. */
  weight: number
  onChange: (range: Range) => void
  current: StreetResult | null
  hoveredBit: number | null
}

/** Один цвет заливки клеток и сколько комбинаций он занимает в каждой. */
interface Layer {
  name: string
  color: string
  cells: Float64Array
}

function cellBackground(layers: Layer[], cell: number, chosen: number, size: number): string {
  const stops: string[] = []
  let from = 0
  for (const { color, cells } of layers) {
    if (cells[cell] <= 0) continue
    const to = from + (cells[cell] / size) * 100
    stops.push(`${color} ${from}% ${to}%`)
    from = to
  }
  const top = Math.max(from, (chosen / size) * 100)
  return `linear-gradient(to top, ${[...stops, `var(--accent-dim) ${from}% ${top}%`, `var(--raised) ${top}%`].join(', ')})`
}

export function Matrix({ range, live, weight, onChange, current, hoveredBit }: Props): React.JSX.Element {
  /** Вес, которым рисует мышь, пока зажата кнопка. */
  const brush = useRef<number | null>(null)
  const [picking, setPicking] = useState<{ cell: number; anchor: { x: number; y: number } } | null>(null)
  const closePicker = useCallback(() => setPicking(null), [])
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
  /** Чем заливать клетку снизу вверх: подсвеченная категория, группы или просто живые руки. */
  const layers = useMemo((): Layer[] => {
    if (!current) return [{ name: 'доступно', color: 'var(--accent)', cells: weightByCell(live) }]
    if (hoveredBit !== null) {
      const matching = current.incoming.map((w, combo) => (current.masks[combo] & (1 << hoveredBit) ? w : 0))
      return [{ name: 'подходит', color: 'var(--highlight)', cells: weightByCell(matching) }]
    }
    if (!current.filtered) {
      return [{ name: 'доступно', color: 'var(--accent)', cells: weightByCell(current.incoming) }]
    }
    return current.groups.map((group, g) => ({
      name: GROUPS[g].toLowerCase(),
      color: `var(--group-${g})`,
      cells: weightByCell(group)
    }))
  }, [current, hoveredBit, live])

  const isFilled = (cell: number, value: number): boolean =>
    CELL_COMBOS[cell].every((combo) => range[combo] === value)
  const paint = (cell: number): void => {
    if (brush.current === null || isFilled(cell, brush.current)) return
    const next = range.slice()
    setCell(next, cell, brush.current)
    onChange(next)
  }

  return (
    <div className="matrix">
      {CELL_NAMES.map((name, cell) => {
        const size = CELL_COMBOS[cell].length
        return (
          <div
            key={name}
            className={selected[cell] > 0 ? 'cell chosen' : 'cell'}
            style={selected[cell] > 0 ? { background: cellBackground(layers, cell, selected[cell], size) } : undefined}
            title={
              selected[cell] > 0
                ? `${name}, ${combos(selected[cell])} комб.: ${layers
                    .filter(({ cells }) => cells[cell] > 0 || layers.length === 1)
                    .map((layer) => `${layer.name} ${combos(layer.cells[cell])}`)
                    .join(', ')}`
                : name
            }
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.preventDefault()
              event.currentTarget.releasePointerCapture(event.pointerId)
              brush.current = isFilled(cell, weight) ? 0 : weight
              paint(cell)
            }}
            onPointerEnter={() => paint(cell)}
            onContextMenu={(event) => {
              event.preventDefault()
              const { left, bottom } = event.currentTarget.getBoundingClientRect()
              setPicking({ cell, anchor: { x: left, y: bottom + 4 } })
            }}
          >
            {name}
          </div>
        )
      })}
      {picking && (
        <SuitPicker
          key={picking.cell}
          {...picking}
          range={range}
          weight={weight}
          onChange={onChange}
          onClose={closePicker}
        />
      )}
    </div>
  )
}
