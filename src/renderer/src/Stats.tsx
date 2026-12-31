import {
  GROUPS,
  frequencyOf,
  isActive,
  setFrequency,
  type StreetFilter,
  type StreetResult
} from '../../core/analysis.ts'
import { BIT, CATEGORIES } from '../../core/classify.ts'
import { PercentPicker } from './PercentPicker.tsx'
import { combos, percent, share } from './format.ts'
import type { Side } from './side.ts'

/** Группа и частота, которые ставит клик по категории. */
export interface Brush {
  group: number
  frequency: number
}

interface Props {
  side: Side
  current: StreetResult
  filter: StreetFilter
  onFilter: (filter: StreetFilter) => void
  brush: Brush
  onBrush: (brush: Brush) => void
  onHover: (bit: number | null) => void
}

export function Stats({ side, current, filter, onFilter, brush, onBrush, onHover }: Props): React.JSX.Element {
  const { street, counts, countsByGroup, groupTotals, filtered, total } = current

  const section = (kind: 'made' | 'draw'): React.JSX.Element[] =>
    CATEGORIES.flatMap(({ id, kind: own, label, hint }, bit) => {
      if (own !== kind) return []
      // Редкая строка: нужна, только когда на доске ривера готовая рука от стрита и выше.
      if (bit === BIT.boardPlays && counts[bit] === 0 && !filter.splits[id]) return []
      const mine = frequencyOf(filter, id, brush.group)
      const split = GROUPS.map((name, g) => ({ name, g, frequency: frequencyOf(filter, id, g) })).filter(
        ({ frequency }) => frequency > 0
      )
      const splitText = split.map(({ name, frequency }) => `${name} ${Math.round(frequency * 100)}%`).join(', ')
      const grouped = countsByGroup[bit].reduce((sum, count) => sum + count, 0)
      return [
        <button
          key={id}
          role="checkbox"
          aria-checked={mine === 1 ? true : split.length > 0 ? 'mixed' : false}
          className={`stat${split.length > 0 ? ' checked' : ''}${counts[bit] === 0 ? ' zero' : ''}`}
          title={[hint, splitText].filter(Boolean).join('\n') || undefined}
          onClick={() =>
            onFilter(setFrequency(filter, id, brush.group, mine === brush.frequency ? 0 : brush.frequency))
          }
          onMouseEnter={() => onHover(bit)}
          onMouseLeave={() => onHover(null)}
        >
          <span className="split">
            {split.map(({ g, frequency }) => (
              <span key={g} className={`group-${g}`} style={{ width: `${frequency * 100}%` }} />
            ))}
            {mine > 0 && <b>{mine === 1 ? '✓' : Math.round(mine * 100)}</b>}
          </span>
          <span className="stat-name">{label}</span>
          <span className="stat-bar">
            {filtered ? (
              <>
                {countsByGroup[bit].map((count, g) => (
                  <span key={g} className={`group-${g}`} style={{ width: `${share(count, total)}%` }} />
                ))}
                <span className="rest" style={{ width: `${share(counts[bit] - grouped, total)}%` }} />
              </>
            ) : (
              <span className="all" style={{ width: `${share(counts[bit], total)}%` }} />
            )}
          </span>
          <span className="stat-percent">{percent(share(counts[bit], total))}</span>
          <span className="stat-combos">{combos(counts[bit])}</span>
        </button>
      ]
    })

  const rest = total - groupTotals.reduce((sum, count) => sum + count, 0)
  const parts = [
    ...GROUPS.map((name, g) => ({ name, kind: `group-${g}`, count: groupTotals[g], group: g })),
    { name: 'Остальные', kind: 'rest', count: Math.max(0, rest), group: null }
  ]

  return (
    <>
      <div className="brush">
        <div className="segmented groups" role="group" aria-label="Группа" title="Рука, подходящая под несколько групп, сначала идёт в ту, что левее">
          {GROUPS.map((name, g) => (
            <button key={name} aria-pressed={brush.group === g} onClick={() => onBrush({ ...brush, group: g })}>
              <i className={`swatch group-${g}`} />
              {name}
            </button>
          ))}
        </div>
        <PercentPicker
          label="Частота"
          title="Какая доля этих рук идёт в выбранную группу"
          groupName="Частота группы"
          customName="Своя частота, %"
          value={brush.frequency}
          onChange={(frequency) => onBrush({ ...brush, frequency })}
        />
      </div>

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
        {!isActive(filter) ? (
          <p className="muted">
            Выбери группу и отметь, какие руки {side === 'villain' ? 'оппонент' : 'ты'} так{' '}
            {side === 'villain' ? 'играет' : 'играешь'}. Рука, подходящая сразу под несколько групп, сначала идёт в
            ту, что левее.
          </p>
        ) : (
          <>
            <div className="share-bar" aria-hidden="true">
              {parts
                .filter(({ count }) => count > 0)
                .map(({ name, kind, count }) => (
                  <span key={kind} className={kind} style={{ flexGrow: count }} title={`${name}: ${percent(share(count, total))}`} />
                ))}
            </div>
            <table className="legend">
              <thead>
                <tr>
                  <th>Группа</th>
                  <th>Доля</th>
                  <th>Комб.</th>
                  <th>{street === 'river' ? '' : 'Дальше'}</th>
                </tr>
              </thead>
              <tbody>
                {parts
                  .filter(({ group, count }) => group === null || count > 0)
                  .map(({ name, kind, count, group }) => (
                    <tr key={kind}>
                      <td>
                        <i className={`swatch ${kind}`} />
                        {name}
                      </td>
                      <td>
                        <strong>{percent(share(count, total))}</strong>
                      </td>
                      <td className="muted">{combos(count)}</td>
                      <td>
                        {group !== null && street !== 'river' && (
                          <input
                            type="checkbox"
                            aria-label={`${name}: переходит на следующую улицу`}
                            title="Переходит на следующую улицу и учитывается в эквити после фильтров"
                            checked={filter.advancing[group]}
                            onChange={() =>
                              onFilter({
                                ...filter,
                                advancing: filter.advancing.map((on, g) => (g === group ? !on : on))
                              })
                            }
                          />
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
      </footer>
    </>
  )
}
