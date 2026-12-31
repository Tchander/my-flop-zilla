import { useEffect, useState } from 'react'
import { COMBO_COUNT } from '../../core/cards.ts'
import { formatRange, parseRange } from '../../core/notation.ts'
import { totalWeight, type Range } from '../../core/range.ts'
import type { Owner, SavedRange } from '../../shared/api.ts'
import { messageOf, percent, share } from './format.ts'

interface Props {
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

export function SavedRanges({ side, range, onLoad }: Props): React.JSX.Element {
  /** null — файл ещё не прочитан или не читается; сохранять в этом состоянии нельзя. */
  const [saved, setSaved] = useState<SavedRange[] | null>(null)
  const [name, setName] = useState('')
  /** Группа, выбранная вручную для открытой вкладки; иначе берётся группа самой вкладки. */
  const [picked, setPicked] = useState<{ side: Owner; owner: Owner } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  /** Диапазон, которому меняют имя или группу, и новые значения. */
  const [editing, setEditing] = useState<{ item: SavedRange; name: string; owner: Owner } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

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

  const target = { name: name.trim(), owner: picked?.side === side ? picked.owner : side }
  const exists = saved?.some((item) => isSame(item, target)) ?? false
  const canSave = saved !== null && target.name !== '' && totalWeight(range) > 0

  const save = async (): Promise<void> => {
    if (!saved || !canSave) return
    const entry = { ...target, range: formatRange(range) }
    const next = exists ? saved.map((item) => (isSame(item, target) ? entry : item)) : [...saved, entry]
    if (await store(next)) setName('')
  }

  const stopEditing = (): void => {
    setEditing(null)
    setProblem(null)
  }
  const finishEditing = async (): Promise<void> => {
    if (!saved || !editing) return
    const { item, owner } = editing
    const next = { ...item, owner, name: editing.name.trim() }
    if (next.name === '' || isSame(next, item)) stopEditing()
    else if (saved.some((other) => isSame(other, next))) setProblem(`Имя «${next.name}» в этой группе уже занято.`)
    else if (await store(saved.map((other) => (isSame(other, item) ? next : other)))) setEditing(null)
  }

  const load = (item: SavedRange): void => {
    const { range: loaded, errors } = parseRange(item.range)
    setProblem(errors.length > 0 ? `В «${item.name}» не разобрано: ${errors.join(', ')}` : null)
    onLoad(loaded)
  }

  const editRow = (item: SavedRange, draft: { name: string; owner: Owner }): React.JSX.Element => (
    <li key={keyOf(item)}>
      <form
        className="edit-saved"
        onSubmit={(event) => {
          event.preventDefault()
          void finishEditing()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') stopEditing()
        }}
      >
        <input
          autoFocus
          aria-label={`Новое имя для «${item.name}»`}
          maxLength={60}
          value={draft.name}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setEditing({ item, ...draft, name: event.target.value })}
        />
        <OwnerPicker
          label={`Группа для «${item.name}»`}
          value={draft.owner}
          onChange={(owner) => setEditing({ item, ...draft, owner })}
        />
        <button type="submit">Готово</button>
      </form>
    </li>
  )

  const viewRow = (item: SavedRange): React.JSX.Element => (
    <li key={keyOf(item)} onMouseLeave={() => setConfirming(null)}>
      <button
        className="load"
        title={`Загрузить на вкладку «${TAB_NAMES[side]}»\n${item.range}`}
        onClick={() => load(item)}
      >
        <span>{item.name}</span>
        <span className="muted">{percent(share(totalWeight(parseRange(item.range).range), COMBO_COUNT))}</span>
      </button>
      <button
        className="remove"
        title="Изменить имя или группу"
        aria-label={`Изменить «${item.name}»`}
        onClick={() => setEditing({ item, name: item.name, owner: item.owner })}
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

      <form
        className="save-form"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <input
          aria-label="Имя диапазона"
          placeholder="Имя, например «BUT опен»"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <OwnerPicker
          label="Сохранить в группу"
          value={target.owner}
          onChange={(owner) => setPicked({ side, owner })}
        />
        <button type="submit" disabled={!canSave}>
          {exists ? 'Перезаписать' : 'Сохранить'}
        </button>
      </form>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}

      {saved &&
        GROUPS.map(({ owner, title }) => {
          const items = saved.filter((item) => item.owner === owner)
          return (
            <section key={owner} aria-label={title}>
              <h4>
                {title} <span className="muted">{items.length > 0 ? items.length : 'пока пусто'}</span>
              </h4>
              <ul>
                {items.map((item) => (editing && isSame(editing.item, item) ? editRow(item, editing) : viewRow(item)))}
              </ul>
            </section>
          )
        })}
    </div>
  )
}
