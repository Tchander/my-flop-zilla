import { useCallback, useMemo, useState } from 'react'
import { FOLD, splitOf } from '../../core/chart.ts'
import { CELL_COMBOS, CELL_NAMES, setCell, weightByCell, type Range } from '../../core/range.ts'
import { SuitPicker } from './SuitPicker.tsx'
import { cellBackground, useBrush, type Layer } from './cells.ts'
import { combos } from './format.ts'

interface Props {
  names: readonly string[]
  ranges: readonly Range[]
  /** Что рисует мышь; без этого матрица только показывает. */
  edit?: { action: number; weight: number; onChange: (range: Range) => void }
  /** Клетка, на которую обратить внимание. */
  focus?: number
}

/** Матрица, где каждое действие своего цвета, а незакрашенное — пас. */
export function ChartMatrix({ names, ranges, edit, focus }: Props): React.JSX.Element {
  const brush = useBrush()
  const [picking, setPicking] = useState<{ cell: number; anchor: { x: number; y: number } } | null>(null)
  const closePicker = useCallback(() => setPicking(null), [])
  const layers = useMemo(
    (): Layer[] =>
      ranges.map((range, i) => ({ name: names[i].toLowerCase(), color: `var(--group-${i})`, cells: weightByCell(range) })),
    [names, ranges]
  )

  const active = edit && ranges[edit.action]
  const isFilled = (cell: number, value: number): boolean =>
    active !== undefined && CELL_COMBOS[cell].every((combo) => active[combo] === value)
  const paint = (cell: number): void => {
    if (!edit || !active || brush.current === null || isFilled(cell, brush.current)) return
    const next = active.slice()
    setCell(next, cell, brush.current)
    edit.onChange(next)
  }

  return (
    <div className={edit ? 'matrix' : 'matrix static'}>
      {CELL_NAMES.map((name, cell) => {
        const size = CELL_COMBOS[cell].length
        const played = layers.reduce((sum, layer) => sum + layer.cells[cell], 0)
        const parts = layers.filter((layer) => layer.cells[cell] > 0)
        return (
          <div
            key={name}
            className={`cell${played > 0 ? ' chosen' : ''}${focus === cell ? ' focus' : ''}`}
            style={played > 0 ? { background: cellBackground(layers, cell, played, size) } : undefined}
            title={`${name}: ${[
              ...parts.map((layer) => `${layer.name} ${combos(layer.cells[cell])}`),
              ...(size - played > 1e-6 ? [`${FOLD.toLowerCase()} ${combos(size - played)}`] : [])
            ].join(', ')} комб.`}
            onPointerDown={(event) => {
              if (!edit || event.button !== 0) return
              event.preventDefault()
              event.currentTarget.releasePointerCapture(event.pointerId)
              brush.current = isFilled(cell, edit.weight) ? 0 : edit.weight
              paint(cell)
            }}
            onPointerEnter={() => paint(cell)}
            onContextMenu={(event) => {
              event.preventDefault()
              if (!edit) return
              const { left, bottom } = event.currentTarget.getBoundingClientRect()
              setPicking({ cell, anchor: { x: left, y: bottom + 4 } })
            }}
          >
            {name}
          </div>
        )
      })}
      {picking && edit && active && (
        <SuitPicker
          key={picking.cell}
          {...picking}
          range={active}
          weight={edit.weight}
          onChange={edit.onChange}
          onClose={closePicker}
        />
      )}
    </div>
  )
}

/** Доли действий словами: «3-бет 50%, колл 50%». */
export function describeSplit(names: readonly string[], ranges: readonly Range[], combo: number): string {
  return splitOf(ranges, combo)
    .map((part, i) => ({ part, name: (names[i] ?? FOLD).toLowerCase() }))
    .filter(({ part }) => part > 0)
    .map(({ part, name }) => `${name} ${Math.round(part * 100)}%`)
    .join(', ')
}
