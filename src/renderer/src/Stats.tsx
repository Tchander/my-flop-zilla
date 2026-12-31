import { useState } from 'react'
import {
  GROUPS,
  frequencyOf,
  isActive,
  setFrequency,
  type StreetFilter,
  type StreetResult
} from '../../core/analysis.ts'
import { BIT, CATEGORIES } from '../../core/classify.ts'
import { FIRST_CUSTOM_BIT, MAX_CUSTOM, type CustomCategory } from '../../core/custom.ts'
import { CategoryEditor } from './CategoryEditor.tsx'
import { PercentPicker } from './PercentPicker.tsx'
import { combos, percent, share } from './format.ts'
import type { Side } from './side.ts'
import type { Categories } from './useCategories.ts'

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
  categories: Categories
  /** Категорию удалили: её правила больше не нужны. */
  onCategoryDeleted: (id: string) => void
}

export function Stats(props: Props): React.JSX.Element {
  const { side, current, filter, onFilter, brush, onBrush, onHover, categories, onCategoryDeleted } = props
  /** Категория в редакторе; null — создаём новую, undefined — редактор закрыт. */
  const [editing, setEditing] = useState<CustomCategory | null | undefined>(undefined)
  const { street, counts, countsByGroup, groupTotals, filtered, total } = current

  const row = (id: string, label: string, hint: string, bit: number): React.JSX.Element => {
    const mine = frequencyOf(filter, id, brush.group)
    const split = GROUPS.map((name, g) => ({ name, g, frequency: frequencyOf(filter, id, g) })).filter(
      ({ frequency }) => frequency > 0
    )
    const splitText = split.map(({ name, frequency }) => `${name} ${Math.round(frequency * 100)}%`).join(', ')
    const grouped = countsByGroup[bit].reduce((sum, count) => sum + count, 0)
    return (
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
    )
  }
  const section = (kind: 'made' | 'draw'): React.JSX.Element[] =>
    CATEGORIES.flatMap((category, bit) => {
      if (category.kind !== kind) return []
      // Редкая строка: нужна, только когда на доске ривера готовая рука от стрита и выше.
      if (bit === BIT.boardPlays && counts[bit] === 0 && !filter.splits[category.id]) return []
      return [row(category.id, category.label, category.hint, bit)]
    })

  const own = categories.list ?? []
  // Список мог только что измениться, а расчёт с новой категорией ещё не готов.
  const ownRows = own.filter((_, i) => FIRST_CUSTOM_BIT + i < counts.length)

  /** Единственная группа, которая идёт дальше; null — идут все. */
  const onlyGroup = filter.advancing.every(Boolean) ? null : filter.advancing.indexOf(true)
  const rest = total - groupTotals.reduce((sum, count) => sum + count, 0)
  const parts = [
    ...GROUPS.map((name, g) => ({ name, kind: `group-${g}`, count: groupTotals[g], group: g })),
    { name: 'Остальные', kind: 'rest', count: Math.max(0, rest), group: null }
  ]

  return (
    <>
      <div className="brush">
        <div
          className="segmented groups"
          role="group"
          aria-label="Группа"
          title="Рука, подходящая под несколько групп, сначала идёт в ту, что левее"
        >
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

      <h3 className="own-title">
        Свои категории
        <button
          className="quiet"
          disabled={categories.list === null || own.length >= MAX_CUSTOM}
          title={own.length >= MAX_CUSTOM ? `Можно создать не больше ${MAX_CUSTOM}` : undefined}
          onClick={() => setEditing(null)}
        >
          + Добавить
        </button>
      </h3>
      {categories.problem && (
        <p className="error" role="alert">
          {categories.problem}
        </p>
      )}
      {ownRows.map((category, i) => (
        <div key={category.id} className="own-row">
          {row(category.id, category.name, `Своя категория «${category.name}»`, FIRST_CUSTOM_BIT + i)}
          <button className="quiet" aria-label={`Изменить «${category.name}»`} title="Изменить" onClick={() => setEditing(category)}>
            ✎
          </button>
        </div>
      ))}
      {editing !== undefined && (
        <CategoryEditor
          category={editing}
          takenNames={own.filter(({ id }) => id !== editing?.id).map(({ name }) => name)}
          current={current}
          onSave={(category) =>
            categories.save(editing ? own.map((c) => (c.id === category.id ? category : c)) : [...own, category])
          }
          onDelete={async (id) => {
            const failure = await categories.save(own.filter((c) => c.id !== id))
            if (!failure) onCategoryDeleted(id)
            return failure
          }}
          onClose={() => setEditing(undefined)}
        />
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
                </tr>
              </thead>
              <tbody>
                {parts
                  .filter(({ group, count }) => group === null || count > 0)
                  .map(({ name, kind, count }) => (
                    <tr key={kind}>
                      <td>
                        <i className={`swatch ${kind}`} />
                        {name}
                      </td>
                      <td>
                        <strong>{percent(share(count, total))}</strong>
                      </td>
                      <td className="muted">{combos(count)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <div className="action">
              <span title="На следующую улицу перейдут только руки, с которыми он так играет">
                {side === 'villain' ? 'Он сыграл' : 'Я сыграл'}
              </span>
              <div className="segmented" role="group" aria-label={side === 'villain' ? 'Он сыграл' : 'Я сыграл'}>
                <button
                  aria-pressed={onlyGroup === null}
                  onClick={() => onFilter({ ...filter, advancing: GROUPS.map(() => true) })}
                >
                  Неважно
                </button>
                {GROUPS.map((name, group) =>
                  groupTotals[group] > 0 || onlyGroup === group ? (
                    <button
                      key={name}
                      aria-pressed={onlyGroup === group}
                      onClick={() => onFilter({ ...filter, advancing: GROUPS.map((_, g) => g === group) })}
                    >
                      {name}
                    </button>
                  ) : null
                )}
              </div>
            </div>
          </>
        )}
      </footer>
    </>
  )
}
