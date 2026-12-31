import { useMemo, useState } from 'react'
import { NO_FILTERS, POSTFLOP, analyze, type Filters, type PostflopStreet } from '../../core/analysis.ts'
import type { Card } from '../../core/cards.ts'
import { emptyRange, type Range } from '../../core/range.ts'
import { BoardPanel, type BoardSlots } from './BoardPanel.tsx'
import { RangePanel } from './RangePanel.tsx'
import { StatsPanel } from './StatsPanel.tsx'
import { StreetPath, type View } from './StreetPath.tsx'

const EMPTY_BOARD: BoardSlots = [null, null, null, null, null]

/** Карты доски подряд с начала, до первого пустого места. */
function dealtCards(slots: BoardSlots): Card[] {
  const gap = slots.indexOf(null)
  return slots.slice(0, gap < 0 ? slots.length : gap) as Card[]
}

export function App(): React.JSX.Element {
  const [range, setRange] = useState<Range>(emptyRange)
  const [board, setBoard] = useState<BoardSlots>(EMPTY_BOARD)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  /** Улица, выбранная вручную; null — показывать последнюю. */
  const [pickedView, setPickedView] = useState<View | null>(null)
  const [hoveredBit, setHoveredBit] = useState<number | null>(null)

  const streets = useMemo(() => analyze(range, dealtCards(board), filters), [range, board, filters])
  const latest: View = streets.at(-1)?.street ?? 'preflop'
  const view: View =
    pickedView === 'preflop' || streets.some((s) => s.street === pickedView) ? pickedView! : latest
  const current = streets.find((s) => s.street === view) ?? null

  const changeBoard = (next: BoardSlots): void => {
    setBoard(next)
    setPickedView(null)
  }
  const changeFilter = (street: PostflopStreet, mask: number): void =>
    setFilters((previous) => ({ ...previous, [street]: mask }))

  return (
    <main className="layout">
      <RangePanel range={range} onChange={setRange} current={current} hoveredBit={hoveredBit} />
      <div className="middle">
        <BoardPanel board={board} onChange={changeBoard} />
        <StreetPath range={range} streets={streets} view={view} onView={setPickedView} />
      </div>
      <StatsPanel
        current={current}
        flopReady={streets.length > 0}
        filter={current ? filters[current.street] : 0}
        anyFilter={POSTFLOP.some((street) => filters[street] !== 0)}
        onFilter={changeFilter}
        onResetAll={() => setFilters(NO_FILTERS)}
        onHover={setHoveredBit}
      />
    </main>
  )
}
