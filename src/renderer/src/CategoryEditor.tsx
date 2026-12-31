import { useEffect, useMemo, useRef, useState } from 'react'
import type { StreetResult } from '../../core/analysis.ts'
import { RANKS } from '../../core/cards.ts'
import { CATEGORIES, type CategoryId } from '../../core/classify.ts'
import { DRAWS, compileCategory, countMatches, problemWith, type CustomCategory } from '../../core/custom.ts'
import { combos, percent, share } from './format.ts'

interface Props {
  /** Редактируемая категория; null — создаём новую. */
  category: CustomCategory | null
  takenNames: string[]
  current: StreetResult
  /** Отдают текст ошибки, если файл не записался. */
  onSave: (category: CustomCategory) => Promise<string | null>
  onDelete: (id: string) => Promise<string | null>
  onClose: () => void
}

type Draft = Omit<CustomCategory, 'id'>

const EMPTY: Draft = { name: '', made: [], draws: {}, kicker: null, flushTop: null, hands: '' }
const TEMPLATES: Draft[] = [
  { ...EMPTY, name: 'Топ, сильный кикер', made: ['topPair'], kicker: { from: 9, to: 12 } },
  { ...EMPTY, name: 'Топ, слабый кикер', made: ['topPair'], kicker: { from: 0, to: 8 } },
  { ...EMPTY, name: 'Натсовое флеш-дро', draws: { flushDraw: true }, flushTop: 1 },
  { ...EMPTY, name: 'Бэкдор флеш-дро', draws: { backdoorFlush: true } }
]
const MADE = CATEGORIES.filter(({ kind, id }) => kind === 'made' && id !== 'boardPlays')
const RANKS_DOWN = [...RANKS].map((name, rank) => ({ name, rank })).reverse()
const PRESENCE = [
  { label: 'Неважно', value: undefined },
  { label: 'Есть', value: true },
  { label: 'Нет', value: false }
]

export function CategoryEditor(props: Props): React.JSX.Element {
  const { category, takenNames, current, onSave, onDelete, onClose } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Draft>(category ?? EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const change = (part: Partial<Draft>): void => {
    setDraft((previous) => ({ ...previous, ...part }))
    setError(null)
  }
  useEffect(() => dialog.current?.showModal(), [])

  const full: CustomCategory = { ...draft, id: category?.id ?? `own-${crypto.randomUUID()}`, name: draft.name.trim() }
  const count = useMemo(() => {
    const probe: CustomCategory = { ...draft, id: 'probe', name: 'проба' }
    return problemWith(probe) ? null : countMatches(compileCategory(probe), current)
  }, [draft, current])

  const save = async (): Promise<void> => {
    const problem = problemWith(full) ?? (takenNames.includes(full.name) ? 'Такое название уже есть.' : null)
    const failure = problem ?? (await onSave(full))
    if (failure) setError(failure)
    else onClose()
  }
  const remove = async (): Promise<void> => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    const failure = await onDelete(full.id)
    if (failure) setError(failure)
    else onClose()
  }

  return (
    <dialog ref={dialog} className="editor" aria-label="Своя категория" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <h2>{category ? 'Изменить категорию' : 'Новая категория'}</h2>

        {!category && (
          <div className="templates">
            <span className="muted">Взять за основу:</span>
            {TEMPLATES.map((template) => (
              <button key={template.name} type="button" onClick={() => change(template)}>
                {template.name}
              </button>
            ))}
          </div>
        )}

        <label className="field">
          <span>Название</span>
          <input autoFocus maxLength={40} value={draft.name} onChange={(event) => change({ name: event.target.value })} />
        </label>

        <p className="muted small">Рука подходит, если выполнены все условия ниже. Ненужные оставь пустыми.</p>

        <fieldset>
          <legend>Готовая рука — любая из отмеченных</legend>
          <div className="chips">
            {MADE.map(({ id, label }) => {
              const on = draft.made.includes(id)
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    change({ made: on ? draft.made.filter((other) => other !== id) : [...draft.made, id as CategoryId] })
                  }
                >
                  {label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="draws">
          <legend>Дро</legend>
          {DRAWS.map(({ id, label }) => (
            <div key={id}>
              <span>{label}</span>
              <div className="segmented" role="group" aria-label={label}>
                {PRESENCE.map(({ label: option, value }) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={draft.draws[id] === value}
                    onClick={() => {
                      const { [id]: _previous, ...rest } = draft.draws
                      change({ draws: value === undefined ? rest : { ...rest, [id]: value } })
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>

        <div className="field">
          <span title="Вторая карта у пары с доской, трипса и туз-хая">Кикер</span>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.kicker !== null}
              onChange={(event) => change({ kicker: event.target.checked ? { from: 9, to: 12 } : null })}
            />
            учитывать
          </label>
          {draft.kicker &&
            (['from', 'to'] as const).map((edge) => (
              <label key={edge}>
                {edge === 'from' ? 'от' : 'до'}{' '}
                <select
                  aria-label={edge === 'from' ? 'Кикер от' : 'Кикер до'}
                  value={draft.kicker![edge]}
                  onChange={(event) => change({ kicker: { ...draft.kicker!, [edge]: Number(event.target.value) } })}
                >
                  {RANKS_DOWN.map(({ name, rank }) => (
                    <option key={rank} value={rank}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
        </div>

        <label className="field">
          <span title="Только для флеша и флеш-дро">Сила флеша</span>
          <select
            value={draft.flushTop ?? ''}
            onChange={(event) => change({ flushTop: event.target.value === '' ? null : Number(event.target.value) })}
          >
            <option value="">Неважно</option>
            <option value={1}>Натсовый</option>
            <option value={2}>Первый или второй</option>
            <option value={3}>Не ниже третьего</option>
          </select>
        </label>

        <label className="field">
          <span>Только руки</span>
          <input
            placeholder="Любые. Например: AK, AQs"
            spellCheck={false}
            value={draft.hands}
            onChange={(event) => change({ hands: event.target.value })}
          />
        </label>

        <p className="preview">
          {count === null ? (
            <span className="muted">Задай условия, и здесь появится, сколько рук подходит.</span>
          ) : (
            <>
              Сейчас подходит: <strong>{combos(count)} комб.</strong>, {percent(share(count, current.total))} диапазона на
              этой улице
            </>
          )}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <footer>
          {category && (
            <button type="button" className="danger" onClick={() => void remove()}>
              {confirming ? 'Точно удалить?' : 'Удалить'}
            </button>
          )}
          <button type="button" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="primary">
            Сохранить
          </button>
        </footer>
      </form>
    </dialog>
  )
}
