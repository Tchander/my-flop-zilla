import type { PostflopStreet, StreetResult } from '../../core/analysis.ts'
import { BIT, CATEGORIES } from '../../core/classify.ts'
import { STREET_NAMES } from './StreetPath.tsx'
import { combos, percent, share } from './format.ts'
import type { Side } from './side.ts'

interface Props {
  side: Side
  current: StreetResult | null
  flopReady: boolean
  filter: number
  anyFilter: boolean
  onFilter: (street: PostflopStreet, mask: number) => void
  onResetAll: () => void
  onHover: (bit: number | null) => void
}

export function StatsPanel(props: Props): React.JSX.Element {
  const { side, current, flopReady, filter, anyFilter, onFilter, onResetAll, onHover } = props

  if (!current) {
    return (
      <section className="panel stats">
        <header className="panel-head">
          <h2>Попадания</h2>
        </header>
        <p className="muted">
          {flopReady
            ? 'На префлопе показывать нечего. Выбери флоп, тёрн или ривер в блоке «Путь диапазона».'
            : 'Выбери диапазон и три карты флопа — здесь появится, как часто диапазон попадает в доску.'}
        </p>
      </section>
    )
  }

  const { street, counts, total, passingTotal } = current
  const section = (kind: 'made' | 'draw'): React.JSX.Element[] =>
    CATEGORIES.flatMap((category, bit) => {
      if (category.kind !== kind) return []
      // Редкая строка: нужна, только когда на доске ривера готовая рука от стрита и выше.
      if (bit === BIT.boardPlays && counts[bit] === 0 && !(filter & (1 << bit))) return []
      const checked = (filter & (1 << bit)) !== 0
      return [
        <label
          key={category.id}
          className={`stat${checked ? ' checked' : ''}${counts[bit] === 0 ? ' zero' : ''}`}
          title={category.hint || undefined}
          onMouseEnter={() => onHover(bit)}
          onMouseLeave={() => onHover(null)}
        >
          <input type="checkbox" checked={checked} onChange={() => onFilter(street, filter ^ (1 << bit))} />
          <span className="stat-name">{category.label}</span>
          <span className="stat-bar">
            <span style={{ width: `${share(counts[bit], total)}%` }} />
          </span>
          <span className="stat-percent">{percent(share(counts[bit], total))}</span>
          <span className="stat-combos">{combos(counts[bit])}</span>
        </label>
      ]
    })

  return (
    <section className="panel stats">
      <header className="panel-head">
        <h2>
          {STREET_NAMES[street]}: {side === 'villain' ? 'попадания оппонента' : 'мои попадания'}
        </h2>
        <span className="muted">{combos(total)} комб.</span>
      </header>

      <h3>Готовая рука</h3>
      {section('made')}
      {street !== 'river' && (
        <>
          <h3>
            Дро <span className="muted">— могут пересекаться с готовой рукой</span>
          </h3>
          {section('draw')}
        </>
      )}

      <footer className="result">
        {filter === 0 ? (
          <p className="muted">
            Отметь, с чем {side === 'villain' ? 'оппонент продолжает' : 'ты продолжаешь'}: увидишь, сколько рук
            останется, и они перейдут на следующую улицу.
          </p>
        ) : (
          <>
            <div className="result-row">
              <span>Продолжают</span>
              <strong>{percent(share(passingTotal, total))}</strong>
              <span className="muted">{combos(passingTotal)} комб.</span>
            </div>
            <div className="result-row">
              <span>Остальные</span>
              <strong>{percent(share(total - passingTotal, total))}</strong>
              <span className="muted">{combos(total - passingTotal)} комб.</span>
            </div>
          </>
        )}
        {anyFilter && (
          <div className="buttons">
            <button disabled={filter === 0} onClick={() => onFilter(street, 0)}>
              Сбросить фильтр улицы
            </button>
            <button onClick={onResetAll}>Сбросить все</button>
          </div>
        )}
      </footer>
    </section>
  )
}
