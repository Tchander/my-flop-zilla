import { useState } from 'react'
import { formatRange, parseRange } from '../../core/notation.ts'
import type { Range } from '../../core/range.ts'

interface Props {
  label: string
  range: Range
  onChange: (range: Range) => void
}

/** Диапазон текстом: правка применяется по Enter или при уходе из поля, Esc отменяет. */
export function RangeText({ label, range, onChange }: Props): React.JSX.Element {
  /** Правка поверх диапазона, для которого она начата; null — показывать запись диапазона. */
  const [edit, setEdit] = useState<{ text: string; errors: string[]; range: Range } | null>(null)
  // Диапазон поменяли не текстом — черновик устарел.
  const draft = edit?.range === range ? edit : null

  const commit = (): void => {
    if (!draft) return
    const parsed = parseRange(draft.text)
    if (parsed.errors.length > 0) setEdit({ ...draft, errors: parsed.errors })
    else {
      setEdit(null)
      onChange(parsed.range)
    }
  }

  return (
    <>
      <textarea
        className={draft?.errors.length ? 'range-text invalid' : 'range-text'}
        aria-label={label}
        spellCheck={false}
        rows={2}
        placeholder="Например: QQ+, AKs, A5s-A2s:0.5, AhKh"
        value={draft?.text ?? formatRange(range)}
        onChange={(event) => setEdit({ text: event.target.value, errors: [], range })}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          } else if (event.key === 'Escape') setEdit(null)
        }}
      />
      {draft && draft.errors.length > 0 && (
        <p className="error" role="alert">
          Не понимаю: {draft.errors.join(', ')}. Исправь или нажми Esc, чтобы вернуть прежний диапазон.
        </p>
      )}
    </>
  )
}
