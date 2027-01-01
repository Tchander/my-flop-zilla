import { useMemo, useState } from 'react'
import {
  FOLD,
  SPOTS,
  actionNames,
  actionRanges,
  findGaps,
  isOpening,
  openingRange,
  playedRange,
  replaceAction,
  spotOf,
  strayHands,
  type Chart,
  type SpotId
} from '../../core/chart.ts'
import { COMBO_COUNT } from '../../core/cards.ts'
import { totalWeight } from '../../core/range.ts'
import { ChartMatrix } from './ChartMatrix.tsx'
import { PercentPicker } from './PercentPicker.tsx'
import { RangeText } from './RangeText.tsx'
import { combos, percent, share } from './format.ts'
import type { StoredList } from './useStoredList.ts'

const isSameChart = (a: Chart, b: Chart): boolean =>
  a.name === b.name && a.from === b.from && a.actions.every((text, i) => text === b.actions[i])

export function ChartsScreen({ stored }: { stored: StoredList<Chart> }): React.JSX.Element {
  const saved = useMemo(() => stored.list ?? [], [stored.list])
  /** Несохранённые правки по id чарта; новые чарты живут только здесь, пока их не сохранят. */
  const [drafts, setDrafts] = useState<Record<string, Chart>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [action, setAction] = useState(0)
  const [weight, setWeight] = useState(1)
  const [problem, setProblem] = useState<string | null>(null)

  const fresh = Object.values(drafts).filter((draft) => !saved.some(({ id }) => id === draft.id))
  const all = [...saved.map((chart) => drafts[chart.id] ?? chart), ...fresh]
  const chart = all.find(({ id }) => id === selectedId) ?? all[0] ?? null
  const original = saved.find(({ id }) => id === chart?.id) ?? null
  const isDirty = (item: Chart): boolean => drafts[item.id] !== undefined

  const select = (id: string): void => {
    setSelectedId(id)
    setAction(0)
    setAdding(false)
    setConfirming(false)
    setProblem(null)
  }
  const dropDraft = (id: string): void =>
    setDrafts(({ [id]: _dropped, ...rest }) => rest)
  const change = (next: Chart): void => {
    setProblem(null)
    if (original && isSameChart(next, original)) dropDraft(next.id)
    else setDrafts((previous) => ({ ...previous, [next.id]: next }))
  }
  const add = (parts: Omit<Chart, 'id'>): void => {
    const id = crypto.randomUUID()
    setDrafts((previous) => ({ ...previous, [id]: { ...parts, id } }))
    select(id)
  }
  const create = (spot: SpotId, name = '', from: string | null = null): void =>
    add({ name, spot, actions: spotOf(spot).actions.map(() => ''), from })
  /** Открывает чарт ответа на 3-бет для этого открытия или заводит новый. */
  const openDefence = (opening: Chart): void => {
    const existing = all.find(({ spot, from }) => spot === 'vs3bet' && from === opening.id)
    if (existing) select(existing.id)
    else create('vs3bet', `${opening.name.replace(/\s*(open|опен)$/i, '')} vs 3bet`, opening.id)
  }
  const save = async (): Promise<void> => {
    if (!chart || !stored.list) return
    const next = { ...chart, name: chart.name.trim() }
    if (next.name === '') return setProblem('Введи название чарта.')
    if (saved.some((other) => other.id !== next.id && other.name === next.name)) {
      return setProblem(`Чарт «${next.name}» уже есть.`)
    }
    const failure = await stored.save(original ? saved.map((c) => (c.id === next.id ? next : c)) : [...saved, next])
    if (failure) setProblem(failure)
    else dropDraft(next.id)
  }
  const remove = async (): Promise<void> => {
    if (!chart) return
    if (!confirming) return setConfirming(true)
    const failure = original ? await stored.save(saved.filter(({ id }) => id !== chart.id)) : null
    if (failure) return setProblem(failure)
    dropDraft(chart.id)
    setSelectedId(null)
    setConfirming(false)
  }

  return (
    <main className="layout charts">
      <section className="panel chart-list">
        <header className="panel-head">
          <h2>Чарты</h2>
          <button className="quiet accent" disabled={stored.list === null} onClick={() => setAdding(!adding)}>
            + Новый
          </button>
        </header>
        {adding && (
          <div className="templates">
            <span className="muted small">Какой спот?</span>
            {SPOTS.map(({ id, title }) => (
              <button key={id} onClick={() => create(id)}>
                {title}
              </button>
            ))}
          </div>
        )}
        {stored.problem && <p className="error">{stored.problem}</p>}
        {all.length === 0 && stored.list && <p className="muted">Пока пусто. Нажми «+ Новый» и выбери спот.</p>}
        {SPOTS.map(({ id: spot, title }) => {
          const items = all.filter((item) => item.spot === spot)
          return items.length === 0 ? null : (
            <section key={spot} aria-label={title}>
              <h3>{title}</h3>
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <button aria-current={item.id === chart?.id} onClick={() => select(item.id)}>
                      <span>{item.name || 'Без названия'}</span>
                      {isDirty(item) && <span className="muted small">не сохранён</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </section>

      {chart && (
        <ChartEditor
          key={chart.id}
          chart={chart}
          charts={all}
          onChange={change}
          action={Math.min(action, chart.actions.length - 1)}
          onAction={setAction}
          weight={weight}
          onWeight={setWeight}
        >
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
          <div className="buttons">
            <button className="primary" disabled={!isDirty(chart)} onClick={() => void save()}>
              Сохранить
            </button>
            <button disabled={!isDirty(chart)} onClick={() => dropDraft(chart.id)}>
              {original ? 'Отменить правки' : 'Не создавать'}
            </button>
          </div>
          <div className="buttons">
            {isOpening(chart) && <button onClick={() => openDefence(chart)}>Против 3-бета →</button>}
            <button onClick={() => add({ ...chart, name: `${chart.name} копия` })}>Сделать копию</button>
            {original && (
              <button className="danger" onClick={() => void remove()} onBlur={() => setConfirming(false)}>
                {confirming ? 'Точно удалить?' : 'Удалить'}
              </button>
            )}
          </div>
        </ChartEditor>
      )}
    </main>
  )
}

interface EditorProps {
  chart: Chart
  /** Все чарты: среди них ищется открытие, с которым этот связан. */
  charts: Chart[]
  onChange: (chart: Chart) => void
  action: number
  onAction: (action: number) => void
  weight: number
  onWeight: (weight: number) => void
  children: React.ReactNode
}

function ChartEditor(props: EditorProps): React.JSX.Element {
  const { chart, charts, onChange, action, onAction, weight, onWeight, children } = props
  const names = actionNames(chart)
  const ranges = useMemo(() => actionRanges(chart), [chart])
  const opening = useMemo(() => openingRange(chart, charts), [chart, charts])
  const gaps = useMemo(() => findGaps(ranges, opening), [ranges, opening])
  const stray = useMemo(() => strayHands(ranges, opening), [ranges, opening])
  const totals = ranges.map((range) => totalWeight(playedRange(range, opening)))
  const base = opening ? totalWeight(opening) : COMBO_COUNT
  const rows = [
    ...names.map((name, i) => ({ name, kind: `group-${i}`, count: totals[i] })),
    { name: FOLD, kind: 'rest', count: base - totals.reduce((sum, count) => sum + count, 0) }
  ]

  return (
    <>
      <section className="panel chart-editor">
        <input
          className="chart-name"
          aria-label="Название чарта"
          placeholder="Название, например «BB vs BTN 2.5x»"
          maxLength={60}
          value={chart.name}
          onChange={(event) => onChange({ ...chart, name: event.target.value })}
        />
        {chart.spot === 'vs3bet' && (
          <label className="opening">
            <span>Моё открытие</span>
            <select
              value={opening ? chart.from! : ''}
              onChange={(event) => onChange({ ...chart, from: event.target.value || null })}
            >
              <option value="">не указано</option>
              {charts.filter(isOpening).map(({ id, name }) => (
                <option key={id} value={id}>
                  {name || 'Без названия'}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="brush">
          <div className="segmented groups" role="group" aria-label="Действие">
            {names.map((name, i) => (
              <button key={name} aria-pressed={action === i} onClick={() => onAction(i)}>
                <i className={`swatch group-${i}`} />
                {name}
              </button>
            ))}
          </div>
          <PercentPicker
            label="Частота"
            title="Как часто ты так играешь эти руки"
            groupName="Частота действия"
            customName="Своя частота действия, %"
            value={weight}
            onChange={onWeight}
          />
        </div>
        <ChartMatrix
          names={names}
          ranges={ranges}
          opening={opening}
          edit={{ action, weight, onChange: (range) => onChange(replaceAction(chart, action, range)) }}
        />
        <RangeText
          key={action}
          label={`${names[action]} текстом`}
          range={ranges[action]}
          onChange={(range) => onChange(replaceAction(chart, action, range))}
        />
      </section>

      <section className="panel chart-summary">
        <header className="panel-head">
          <h2>Итог</h2>
          <span className="muted">{spotOf(chart.spot).hint.toLowerCase()}</span>
        </header>
        <div className="share-bar" aria-hidden="true">
          {rows
            .filter(({ count }) => count > 1e-6)
            .map(({ kind, count }) => (
              <span key={kind} className={kind} style={{ flexGrow: count }} />
            ))}
        </div>
        <table className="legend">
          <tbody>
            {rows.map(({ name, kind, count }) => (
              <tr key={kind}>
                <td>
                  <i className={`swatch ${kind}`} />
                  {name}
                </td>
                <td>
                  <strong>{percent(share(count, base))}</strong>
                </td>
                <td className="muted">{combos(count)} комб.</td>
              </tr>
            ))}
          </tbody>
        </table>

        {opening && <p className="muted small">Проценты — от рук, которые ты открываешь ({combos(base)} комб.).</p>}
        {stray.length > 0 && (
          <div className="gaps" role="status">
            <h3>Эти руки ты не открываешь</h3>
            <p>{stray.join(', ')}. В расчёты и тренажёр они не попадают.</p>
          </div>
        )}
        {gaps.length > 0 && (
          <div className="gaps" role="status">
            <h3>Проверь, не пропустил ли</h3>
            <ul>
              {gaps.slice(0, 8).map(({ hand, weaker }) => (
                <li key={hand}>
                  <strong>{hand}</strong> играешь реже, чем {weaker}
                </li>
              ))}
            </ul>
            {gaps.length > 8 && <p className="muted small">и ещё {gaps.length - 8}</p>}
          </div>
        )}
        {children}
        <p className="muted small">
          Выбери действие и отметь руки в матрице: рука переходит к нему от остальных действий. Незакрашенное — пас.
          Правый клик — масти.
        </p>
      </section>
    </>
  )
}
