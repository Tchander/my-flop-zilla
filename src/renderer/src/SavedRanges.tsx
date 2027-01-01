import { useEffect, useMemo, useState } from 'react'
import { COMBO_COUNT } from '../../core/cards.ts'
import { actionNames, actionRanges, openingRange, playedRange, type Chart } from '../../core/chart.ts'
import { formatRange, parseRange } from '../../core/notation.ts'
import { totalWeight, type Range } from '../../core/range.ts'
import type { Owner, SavedRange } from '../../shared/api.ts'
import { Fold } from './Fold.tsx'
import { messageOf, percent, share } from './format.ts'

interface Props {
  charts: Chart[]
  /** Открытая вкладка: туда загружаются диапазоны, и её группа предлагается при сохранении. */
  side: Owner
  range: Range
  onLoad: (range: Range) => void
}

const GROUPS: { owner: Owner; title: string }[] = [
  { owner: 'hero', title: 'Мои' },
  { owner: 'villain', title: 'Оппоненты' }
]
const TAB_NAMES: Record<Owner, string> = { hero: 'Я', villain: 'Оппонент' }

/** Имена могут повторяться в разных группах, но не внутри одной. */
const isSame = (a: Pick<SavedRange, 'owner' | 'name'>, b: Pick<SavedRange, 'owner' | 'name'>): boolean =>
  a.owner === b.owner && a.name === b.name
const keyOf = ({ owner, name }: SavedRange): string => `${owner}:${name}`

type Identity = Pick<SavedRange, 'owner' | 'name'>
/** Правка сохранённого диапазона: какого и на что меняют имя и группу. Руки берутся из матрицы. */
interface Draft extends Identity {
  item: Identity
}
/** Диапазон, который заменили, не сохранив: его можно вернуть. */
interface Replaced {
  range: Range
  draft: Draft | null
  /** Что загрузили вместо него; кнопка нужна, пока это не начали менять. */
  by: Range
}
type PerTab<T> = Record<Owner, T | null>

function OwnerPicker(props: { label: string; value: Owner; onChange: (owner: Owner) => void }): React.JSX.Element {
  return (
    <div className="segmented" role="group" aria-label={props.label}>
      {GROUPS.map(({ owner, title }) => (
        <button key={owner} type="button" aria-pressed={props.value === owner} onClick={() => props.onChange(owner)}>
          {title}
        </button>
      ))}
    </div>
  )
}

export function SavedRanges({ charts, side, range, onLoad }: Props): React.JSX.Element {
  /** null — файл ещё не прочитан или не читается; сохранять в этом состоянии нельзя. */
  const [saved, setSaved] = useState<SavedRange[] | null>(null)
  const [name, setName] = useState('')
  /** Группа, выбранная вручную для открытой вкладки; иначе берётся группа самой вкладки. */
  const [picked, setPicked] = useState<{ side: Owner; owner: Owner } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [draftBy, setDraftBy] = useState<PerTab<Draft>>({ hero: null, villain: null })
  const [replacedBy, setReplacedBy] = useState<PerTab<Replaced>>({ hero: null, villain: null })
  /** Из какого сохранённого диапазона взяты руки на вкладке. */
  const [baseBy, setBaseBy] = useState<PerTab<Identity>>({ hero: null, villain: null })
  const setDraft = (draft: Draft | null): void => setDraftBy((previous) => ({ ...previous, [side]: draft }))
  const setBase = (base: Identity | null): void => setBaseBy((previous) => ({ ...previous, [side]: base }))

  useEffect(() => {
    window.desktop.loadRanges().then(
      ({ items, warning }) => {
        setSaved(items)
        setProblem(warning)
      },
      (error) => setProblem(`Не удалось прочитать сохранённые диапазоны: ${messageOf(error)}`)
    )
  }, [])

  const store = async (next: SavedRange[]): Promise<boolean> => {
    try {
      await window.desktop.saveRanges(next)
      setSaved(next)
      setProblem(null)
      return true
    } catch (error) {
      setProblem(`Не удалось сохранить: ${messageOf(error)}`)
      return false
    }
  }

  const find = (identity: Identity | null): SavedRange | null =>
    (identity && saved?.find((item) => isSame(item, identity))) ?? null
  const notation = useMemo(() => formatRange(range), [range])
  /** Диапазоны действий каждого чарта; у ответа на 3-бет — только руки, которые открывались. */
  const chartActions = useMemo(
    () =>
      charts.map((chart) => {
        const opening = openingRange(chart, charts)
        return { chart, texts: actionRanges(chart).map((action) => formatRange(playedRange(action, opening))) }
      }),
    [charts]
  )
  const isEmpty = notation === ''
  /** Отличаются ли руки в матрице от сохранённых. Сравниваем записи: в файле веса округлены. */
  const differs = (item: SavedRange): boolean => formatRange(parseRange(item.range).range) !== notation

  const edited = find(draftBy[side]?.item ?? null)
  const draft = edited && draftBy[side]
  const base = find(baseBy[side])
  const replaced = replacedBy[side]?.by === range ? replacedBy[side] : null

  const target = { name: name.trim(), owner: picked?.side === side ? picked.owner : side }
  const taken = find(target) !== null

  /** Меняет руки в матрице, запоминая прежние, если они нигде не сохранены. */
  const show = (next: Range, nextDraft: Draft | null, nextBase: Identity | null): void => {
    const unsaved = edited
      ? differs(edited) || !isSame(draft!, edited)
      : !isEmpty &&
        !saved?.some((item) => !differs(item)) &&
        !chartActions.some(({ texts }) => texts.includes(notation))
    setReplacedBy((previous) => ({ ...previous, [side]: unsaved ? { range, draft, by: next } : null }))
    setDraft(nextDraft)
    setBase(nextBase)
    setProblem(null)
    onLoad(next)
  }

  const load = (item: SavedRange): void => {
    const { range: loaded, errors } = parseRange(item.range)
    show(loaded, null, item)
    if (errors.length > 0) setProblem(`В «${item.name}» не разобрано: ${errors.join(', ')}`)
  }

  const saveNew = async (): Promise<void> => {
    if (!saved || target.name === '' || isEmpty || taken) return
    if (!(await store([...saved, { ...target, range: notation }]))) return
    setName('')
    setBase(target)
  }

  const startEditing = (item: SavedRange): void => {
    const next: Draft = { item, name: item.name, owner: item.owner }
    if (edited && isSame(edited, item)) return
    // Руки уже взяты из этого диапазона и, возможно, поправлены: продолжаем с ними.
    if (!edited && base && isSame(base, item) && !isEmpty) {
      setDraft(next)
      setProblem(null)
    } else show(parseRange(item.range).range, next, item)
  }
  const cancelEditing = (): void => {
    if (edited) show(parseRange(edited.range).range, null, edited)
  }
  const finishEditing = async (): Promise<void> => {
    if (!saved || !edited || !draft || isEmpty) return
    const next: SavedRange = { name: draft.name.trim(), owner: draft.owner, range: notation }
    if (next.name === '') setProblem('Введи название.')
    else if (!isSame(next, edited) && find(next)) setProblem(`Имя «${next.name}» в этой группе уже занято.`)
    else if (await store(saved.map((item) => (isSame(item, edited) ? next : item)))) {
      // Тот же диапазон мог быть открыт и на другой вкладке: пусть она знает его новое имя.
      const follow = (current: Identity | null): Identity | null => (current && isSame(current, edited) ? next : current)
      setBaseBy(({ hero, villain }) => ({ hero: follow(hero), villain: follow(villain) }))
      setDraftBy((previous) => {
        const other = side === 'hero' ? 'villain' : 'hero'
        const theirs = previous[other]
        const updated = theirs && isSame(theirs.item, edited) ? { ...theirs, item: next } : theirs
        return { ...previous, [side]: null, [other]: updated }
      })
    }
  }

  const viewRow = (item: SavedRange): React.JSX.Element => (
    <li key={keyOf(item)} onMouseLeave={() => setConfirming(null)}>
      <button
        className="load"
        aria-current={edited !== null && isSame(edited, item)}
        title={`Взять руки на вкладку «${TAB_NAMES[side]}». Сам диапазон не изменится.\n${item.range}`}
        onClick={() => load(item)}
      >
        <span>{item.name}</span>
        <span className="muted">{percent(share(totalWeight(parseRange(item.range).range), COMBO_COUNT))}</span>
      </button>
      <button
        className="remove"
        title="Изменить этот диапазон: руки, имя, группу"
        aria-label={`Изменить «${item.name}»`}
        onClick={() => startEditing(item)}
      >
        ✎
      </button>
      {confirming === keyOf(item) ? (
        <button
          className="remove confirm"
          onClick={() => void store((saved ?? []).filter((other) => !isSame(other, item)))}
        >
          Удалить?
        </button>
      ) : (
        <button className="remove" aria-label={`Удалить «${item.name}»`} onClick={() => setConfirming(keyOf(item))}>
          ×
        </button>
      )}
    </li>
  )

  return (
    <div className="saved">
      <header className="panel-head">
        <h3>Сохранённые</h3>
        <button
          className="quiet"
          onClick={() =>
            window.desktop
              .openDataFolder()
              .catch((error) => setProblem(`Не удалось открыть папку: ${messageOf(error)}`))
          }
        >
          Открыть папку
        </button>
      </header>

      {replaced && (
        <div className="notice" role="status">
          <span>
            {replaced.draft ? `Правка «${replaced.draft.item.name}» не сохранена` : 'Прежний диапазон не был сохранён'}
          </span>
          <button
            onClick={() => {
              setReplacedBy((previous) => ({ ...previous, [side]: null }))
              setDraft(replaced.draft)
              setBase(replaced.draft?.item ?? null)
              onLoad(replaced.range)
            }}
          >
            Вернуть
          </button>
        </div>
      )}

      {edited && draft ? (
        <form
          className="save-form editing"
          onSubmit={(event) => {
            event.preventDefault()
            void finishEditing()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') cancelEditing()
          }}
        >
          <p>
            <strong>Правка «{edited.name}»</strong> <span className="muted">— руки меняй в матрице</span>
          </p>
          <input
            aria-label="Название"
            maxLength={60}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
          <OwnerPicker label="Группа" value={draft.owner} onChange={(owner) => setDraft({ ...draft, owner })} />
          <button type="submit" className="primary" disabled={isEmpty}>
            Сохранить правку
          </button>
          <button type="button" onClick={cancelEditing}>
            Отмена
          </button>
        </form>
      ) : (
        <form
          className="save-form"
          onSubmit={(event) => {
            event.preventDefault()
            void saveNew()
          }}
        >
          <input
            aria-label="Имя диапазона"
            placeholder="Имя нового диапазона"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <OwnerPicker
            label="Сохранить в группу"
            value={target.owner}
            onChange={(owner) => setPicked({ side, owner })}
          />
          <button type="submit" disabled={saved === null || target.name === '' || isEmpty || taken}>
            Сохранить
          </button>
          {taken ? (
            <p className="error small">Имя занято. Введи другое, а чтобы изменить этот диапазон, нажми у него ✎.</p>
          ) : (
            base &&
            !isEmpty &&
            differs(base) && (
              <p className="muted small">На основе «{base.name}». Он не изменится, сохрани под новым именем.</p>
            )
          )}
        </form>
      )}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}

      {charts.length > 0 && (
        <Fold title="Чарты" note={charts.length}>
          <ul>
            {chartActions.map(({ chart, texts }) => (
              <li key={chart.id} className="chart-row">
                <span>{chart.name}</span>
                {actionNames(chart).map((action, i) => (
                  <button
                    key={action}
                    disabled={texts[i] === ''}
                    aria-label={`${chart.name}: ${action}`}
                    title={`Взять «${action}» на вкладку «${TAB_NAMES[side]}»\n${texts[i]}`}
                    onClick={() => show(parseRange(texts[i]).range, null, null)}
                  >
                    <i className={`swatch group-${i}`} />
                    {action}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </Fold>
      )}
      {saved &&
        GROUPS.map(({ owner, title }) => {
          const items = saved.filter((item) => item.owner === owner)
          return (
            <Fold key={owner} title={title} note={items.length > 0 ? items.length : 'пока пусто'}>
              <ul>{items.map(viewRow)}</ul>
            </Fold>
          )
        })}
    </div>
  )
}
