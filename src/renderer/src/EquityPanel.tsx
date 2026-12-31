import type { EquityInput } from '../../core/equity.ts'
import { percent } from './format.ts'
import { useJobs } from './useJobs.ts'

export interface EquityRow {
  label: string
  input: EquityInput
}

interface Props {
  /** Кто играет с моей стороны, например «Моя рука A♠K♦». */
  hero: string
  rows: EquityRow[]
  inputs: EquityInput[]
  /** Чего не хватает для расчёта. */
  hint: string | null
}

export function EquityPanel({ hero, rows, inputs, hint }: Props): React.JSX.Element {
  const { replies, stale, failure } = useJobs('equity', inputs)

  return (
    <section className="panel equity">
      <header className="panel-head">
        <h2>Эквити</h2>
        {!hint && <span className="muted">{hero}</span>}
      </header>
      {failure && (
        <p className="error" role="alert">
          Расчёт не работает: {failure}
        </p>
      )}
      {hint ? (
        <p className="muted">{hint}</p>
      ) : (
        rows.map(({ label }, index) => {
          const reply = replies[index]
          const result = reply?.result
          return (
            <div key={label} className={stale || !reply?.done ? 'equity-row pending' : 'equity-row'}>
              <span className="equity-label">{label}</span>
              <strong>{result ? percent(result.equity * 100) : reply?.done ? '—' : '…'}</strong>
              <span className="equity-bar">
                {result && (
                  <>
                    <span className="wins" style={{ width: `${result.win * 100}%` }} />
                    <span className="ties" style={{ width: `${result.tie * 100}%` }} />
                  </>
                )}
              </span>
              <span className="muted small">
                {result
                  ? `победа ${percent(result.win * 100)} · делёж ${percent(result.tie * 100)} · ${
                      result.exact ? 'точно' : `±${percent(Math.max(result.error * 200, 0.1))}`
                    }`
                  : reply?.done
                    ? 'нет совместимых рук'
                    : 'считаю'}
              </span>
            </div>
          )
        })
      )}
    </section>
  )
}
