import type { PostflopStreet, StreetResult } from '../../core/analysis.ts'
import { totalWeight, type Range } from '../../core/range.ts'
import { combos, percent, share } from './format.ts'

export type View = 'preflop' | PostflopStreet

export const STREET_NAMES: Record<View, string> = {
  preflop: 'Префлоп',
  flop: 'Флоп',
  turn: 'Тёрн',
  river: 'Ривер'
}

interface Props {
  /** Диапазон на префлопе без известных карт. */
  live: Range
  streets: StreetResult[]
  view: View
  onView: (view: View) => void
}

/** Как диапазон сужается от улицы к улице; строка переключает улицу для просмотра. */
export function StreetPath({ live, streets, view, onView }: Props): React.JSX.Element {
  const start = totalWeight(live)
  const rows: { view: View; total: number; passing: number }[] = [
    { view: 'preflop', total: start, passing: start },
    ...streets.map((s) => ({ view: s.street, total: s.total, passing: s.passingTotal }))
  ]

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Путь диапазона</h2>
      </header>
      <ol className="path">
        {rows.map((row) => (
          <li key={row.view}>
            <button
              className={row.view === view ? 'current' : ''}
              aria-pressed={row.view === view}
              onClick={() => onView(row.view)}
            >
              <span className="path-name">{STREET_NAMES[row.view]}</span>
              <span className="path-bar">
                <span className="entered" style={{ width: `${share(row.total, start)}%` }} />
                <span className="passed" style={{ width: `${share(row.passing, start)}%` }} />
              </span>
              <span className="path-numbers">
                {row.passing === row.total
                  ? `${combos(row.total)} комб.`
                  : `${combos(row.total)} → ${combos(row.passing)} (${percent(share(row.passing, row.total))})`}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
