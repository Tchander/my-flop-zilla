import { useState } from 'react'
import { CALL, NO_FILTER, isActive, type StreetFilter, type StreetResult } from '../../core/analysis.ts'
import type { EquityInput } from '../../core/equity.ts'
import { EquityGraph } from './EquityGraph.tsx'
import { NextCards } from './NextCards.tsx'
import { Stats, type Brush } from './Stats.tsx'
import { STREET_NAMES, type View } from './StreetPath.tsx'
import { combos } from './format.ts'
import type { Side } from './side.ts'
import type { Categories } from './useCategories.ts'

interface Props {
  side: Side
  view: View
  current: StreetResult | null
  flopReady: boolean
  filter: StreetFilter
  anyFilter: boolean
  onFilter: (filter: StreetFilter) => void
  onResetAll: () => void
  onHover: (bit: number | null) => void
  /** Спот для графика и следующей карты: руки обеих сторон после фильтров. */
  spot: EquityInput | null
  spotLabel: string
  hint: string | null
  categories: Categories
  onCategoryDeleted: (id: string) => void
}

const TABS = [
  { id: 'stats', label: 'Попадания' },
  { id: 'graph', label: 'График' },
  { id: 'next', label: 'Следующая карта' }
] as const
type Tab = (typeof TABS)[number]['id']

/** Правая колонка: попадания с группами, график эквити и карта «hotness». */
export function DetailsPanel(props: Props): React.JSX.Element {
  const { side, view, current, flopReady, filter, anyFilter, onFilter, onResetAll, onHover, spot, spotLabel, hint } = props
  const { categories, onCategoryDeleted } = props
  const [tab, setTab] = useState<Tab>('stats')
  const [brush, setBrush] = useState<Brush>({ group: CALL, frequency: 1 })

  const content = (): React.JSX.Element => {
    if (tab === 'stats') {
      return current ? (
        <Stats
          side={side}
          current={current}
          filter={filter}
          onFilter={onFilter}
          brush={brush}
          onBrush={setBrush}
          onHover={onHover}
          categories={categories}
          onCategoryDeleted={onCategoryDeleted}
        />
      ) : (
        <p className="muted">
          {flopReady
            ? 'На префлопе показывать нечего. Выбери флоп, тёрн или ривер в блоке «Путь диапазона».'
            : 'Выбери диапазон и три карты флопа — здесь появится, как часто диапазон попадает в доску.'}
        </p>
      )
    }
    if (tab === 'next' && view === 'preflop') return <p className="muted">Работает на флопе и тёрне: выбери доску.</p>
    if (tab === 'next' && view === 'river') return <p className="muted">На ривере следующей карты нет.</p>
    if (!spot) return <p className="muted">{hint}</p>
    return tab === 'graph' ? <EquityGraph input={spot} /> : <NextCards input={spot} />
  }

  return (
    <section className="panel details">
      <div className="segmented tabs" role="tablist">
        {TABS.map(({ id, label }) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <header className="panel-head">
        <h2>
          {STREET_NAMES[view]}
          {tab === 'stats' && (side === 'villain' ? ' · оппонент' : ' · я')}
          {tab === 'graph' && ' · эквити рук'}
        </h2>
        {tab === 'stats' && current && <span className="muted nowrap">{combos(current.total)} комб.</span>}
        {tab !== 'stats' && spot && <span className="muted">{spotLabel}</span>}
        {tab === 'stats' && anyFilter && (
          <span className="resets">
            <button
              className="quiet"
              title="Убрать группы на этой улице"
              disabled={!isActive(filter)}
              onClick={() => onFilter(NO_FILTER)}
            >
              Сбросить
            </button>
            <button className="quiet" title="Убрать группы на всех улицах" onClick={onResetAll}>
              Все улицы
            </button>
          </span>
        )}
      </header>
      {content()}
    </section>
  )
}
