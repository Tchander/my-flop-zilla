import { useEffect, useState } from 'react'
import { COMBO_COUNT } from '../../core/cards.ts'
import { formatRange, parseRange } from '../../core/notation.ts'
import { totalWeight, type Range } from '../../core/range.ts'
import type { SavedRange } from '../../shared/api.ts'
import { percent, share } from './format.ts'

interface Props {
  range: Range
  onLoad: (range: Range) => void
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export function SavedRanges({ range, onLoad }: Props): React.JSX.Element {
  /** null — файл ещё не прочитан или не читается; сохранять в этом состоянии нельзя. */
  const [saved, setSaved] = useState<SavedRange[] | null>(null)
  const [name, setName] = useState('')
  const [confirming, setConfirming] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    window.desktop.loadRanges().then(
      ({ ranges, warning }) => {
        setSaved(ranges)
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

  const trimmed = name.trim()
  const exists = saved?.some((item) => item.name === trimmed) ?? false
  const canSave = saved !== null && trimmed !== '' && totalWeight(range) > 0

  const save = async (): Promise<void> => {
    if (!saved || !canSave) return
    const entry = { name: trimmed, range: formatRange(range) }
    const next = exists ? saved.map((item) => (item.name === trimmed ? entry : item)) : [...saved, entry]
    if (await store(next)) setName('')
  }

  const load = (item: SavedRange): void => {
    const { range: loaded, errors } = parseRange(item.range)
    setProblem(errors.length > 0 ? `В «${item.name}» не разобрано: ${errors.join(', ')}` : null)
    onLoad(loaded)
  }

  return (
    <div className="saved">
      <header className="panel-head">
        <h3>Сохранённые</h3>
        <button
          className="quiet"
          onClick={() =>
            window.desktop
              .openRangesFolder()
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
          placeholder="Имя, например «BTN опен»"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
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

      {saved?.length === 0 && <p className="muted small">Пока пусто. Выбери руки, введи имя и сохрани.</p>}
      <ul>
        {saved?.map((item) => (
          <li key={item.name} onMouseLeave={() => setConfirming(null)}>
            <button className="load" title={item.range} onClick={() => load(item)}>
              <span>{item.name}</span>
              <span className="muted">
                {percent(share(totalWeight(parseRange(item.range).range), COMBO_COUNT))}
              </span>
            </button>
            {confirming === item.name ? (
              <button
                className="remove confirm"
                onClick={() => void store(saved.filter((other) => other.name !== item.name))}
              >
                Удалить?
              </button>
            ) : (
              <button
                className="remove"
                aria-label={`Удалить «${item.name}»`}
                onClick={() => setConfirming(item.name)}
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
