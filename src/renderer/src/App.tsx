import { useMemo, useState } from 'react'
import { NO_FILTER, NO_FILTERS, POSTFLOP, analyze, isActive, type StreetFilter } from '../../core/analysis.ts'
import { cardLabel, type Card } from '../../core/cards.ts'
import type { EquityInput } from '../../core/equity.ts'
import { emptyRange, singleHand, totalWeight, withoutCards, type Range } from '../../core/range.ts'
import { EMPTY_TABLE, dealtBoard, handCards, type Place, type Table } from '../../core/table.ts'
import { CardsPanel } from './CardsPanel.tsx'
import { DetailsPanel } from './DetailsPanel.tsx'
import { EquityPanel, type EquityRow } from './EquityPanel.tsx'
import { RangePanel } from './RangePanel.tsx'
import { StreetPath, type View } from './StreetPath.tsx'
import type { Player, PlayerView, Side } from './side.ts'

const newPlayer = (): Player => ({ range: emptyRange(), filters: NO_FILTERS })

/** Диапазон стороны без известных карт, проведённый по улицам. */
function usePlayerView({ range, filters }: Player, known: Card[], board: Card[]): PlayerView {
  return useMemo(() => {
    const live = withoutCards(range, known)
    return { live, streets: analyze(live, board, filters) }
  }, [range, filters, known, board])
}

interface EquitySetup {
  hero: string
  rows: EquityRow[]
  inputs: EquityInput[]
  hint: string | null
}

function equitySetup(table: Table, view: View, hero: PlayerView, villain: PlayerView): EquitySetup {
  const nothing = (hint: string): EquitySetup => ({ hero: '', rows: [], inputs: [], hint })
  const hand = handCards(table)
  if (hand.length === 1) return nothing('Выбери вторую карту своей руки.')

  const at = ({ live, streets }: PlayerView): { incoming: Range; passing: Range; filtered: boolean } =>
    streets.find((s) => s.street === view) ?? { incoming: live, passing: live, filtered: false }
  const fixed = hand.length === 2 ? singleHand(hand[0], hand[1]) : null
  const mine = fixed ? { incoming: fixed, passing: fixed, filtered: false } : at(hero)
  const theirs = at(villain)
  if (totalWeight(mine.incoming) === 0) {
    return nothing('Выбери свою руку в блоке «Карты» или задай свой диапазон на вкладке «Я» слева.')
  }
  if (totalWeight(theirs.incoming) === 0) return nothing('У оппонента нет рук: задай его диапазон слева.')

  const board = view === 'preflop' ? [] : dealtBoard(table).slice(0, 3 + POSTFLOP.indexOf(view))
  const input = (a: Range, b: Range): EquityInput => ({ hero: a, villain: b, board, dead: table.dead })
  const rows: EquityRow[] = [
    { label: fixed ? 'Против всего диапазона' : 'Диапазоны целиком', input: input(mine.incoming, theirs.incoming) }
  ]
  if (mine.filtered || theirs.filtered) {
    rows.push({
      label: fixed ? 'Против продолжающих' : 'После фильтров',
      input: input(mine.passing, theirs.passing)
    })
  }
  return {
    hero: fixed ? `моя рука ${hand.map(cardLabel).join('')}` : 'мой диапазон против диапазона',
    rows,
    inputs: rows.map((row) => row.input),
    hint: null
  }
}

export function App(): React.JSX.Element {
  const [players, setPlayers] = useState<Record<Side, Player>>(() => ({ villain: newPlayer(), hero: newPlayer() }))
  /** Чей диапазон сейчас в матрице, пути и попаданиях. */
  const [side, setSide] = useState<Side>('villain')
  const [table, setTable] = useState<Table>(EMPTY_TABLE)
  const [target, setTarget] = useState<Place>('board')
  /** Улица, выбранная вручную; null — показывать последнюю. */
  const [pickedView, setPickedView] = useState<View | null>(null)
  const [hoveredBit, setHoveredBit] = useState<number | null>(null)

  const board = useMemo(() => dealtBoard(table), [table])
  // Мою руку оппонент держать не может, а мой диапазон от неё не зависит.
  const knownToVillain = useMemo(() => [...table.dead, ...handCards(table)], [table])
  const knownToHero = useMemo(() => [...table.dead], [table])
  const views: Record<Side, PlayerView> = {
    villain: usePlayerView(players.villain, knownToVillain, board),
    hero: usePlayerView(players.hero, knownToHero, board)
  }

  const { range, filters } = players[side]
  const { live, streets } = views[side]
  const latest: View = streets.at(-1)?.street ?? 'preflop'
  const view: View =
    pickedView === 'preflop' || streets.some((s) => s.street === pickedView) ? pickedView! : latest
  const current = streets.find((s) => s.street === view) ?? null

  const equity = useMemo(
    () => equitySetup(table, view, views.hero, views.villain),
    [table, view, views.hero, views.villain]
  )

  const update = (change: Partial<Player>): void =>
    setPlayers((previous) => ({ ...previous, [side]: { ...previous[side], ...change } }))
  const changeTable = (next: Table): void => {
    if (next.board.some((card, i) => card !== table.board[i])) setPickedView(null)
    setTable(next)
  }
  const changeFilter = (filter: StreetFilter): void => {
    if (current) update({ filters: { ...filters, [current.street]: filter } })
  }

  return (
    <main className="layout">
      <RangePanel
        side={side}
        onSide={setSide}
        range={range}
        live={live}
        onChange={(next) => update({ range: next })}
        current={current}
        hoveredBit={hoveredBit}
      />
      <div className="middle">
        <CardsPanel table={table} onChange={changeTable} target={target} onTarget={setTarget} />
        <EquityPanel {...equity} />
        <StreetPath live={live} streets={streets} view={view} onView={setPickedView} />
      </div>
      <DetailsPanel
        side={side}
        view={view}
        current={current}
        flopReady={streets.length > 0}
        filter={current ? filters[current.street] : NO_FILTER}
        anyFilter={POSTFLOP.some((street) => isActive(filters[street]))}
        onFilter={changeFilter}
        onResetAll={() => update({ filters: NO_FILTERS })}
        onHover={setHoveredBit}
        spot={equity.inputs.at(-1) ?? null}
        spotLabel={equity.inputs.length > 1 ? 'после фильтров' : 'диапазоны целиком'}
        hint={equity.hint}
      />
    </main>
  )
}
