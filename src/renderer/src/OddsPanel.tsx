import { useMemo, useState } from 'react'
import { CALL, CHECK, RAISE } from '../../core/analysis.ts'
import type { Card } from '../../core/cards.ts'
import type { EquityInput } from '../../core/equity.ts'
import { betEv, bluffEv, callEv, checkEv, equityNeeded, foldsNeeded } from '../../core/odds.ts'
import { totalWeight, type Range } from '../../core/range.ts'
import { percent, signed } from './format.ts'
import { useJobs } from './useJobs.ts'

/** Всё, что калькулятору нужно знать о споте. */
export interface OddsSpot {
  /** Моя рука; null, если не выбрана. */
  hand: Range | null
  handLabel: string
  board: readonly Card[]
  dead: readonly Card[]
  /** Весь диапазон оппонента на этой улице. */
  incoming: Range
  /** Его группы; null, если они не заданы. */
  groups: Range[] | null
}

type Mode = 'bet' | 'call'
const SIZES = [
  { label: '⅓', part: 1 / 3 },
  { label: '½', part: 1 / 2 },
  { label: '⅔', part: 2 / 3 },
  { label: 'банк', part: 1 }
]
/** Расчёт упрощённый, поэтому разница меньше этой доли банка — не повод менять решение. */
const CLOSE = 0.03

function parseAmount(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(value) && value > 0 ? value : null
}
const amountText = (value: number): string => String(Math.round(value * 100) / 100).replace('.', ',')

interface Line {
  label: string
  value: string
  note?: string
}

export function OddsPanel({ spot }: { spot: OddsSpot }): React.JSX.Element {
  const [mode, setMode] = useState<Mode>('bet')
  const [potText, setPotText] = useState('')
  const [betText, setBetText] = useState('')
  const pot = parseAmount(potText)
  const bet = parseAmount(betText)

  const { hand, handLabel, board, dead, incoming, groups } = spot
  /** Эквити моей руки против всего диапазона и против нужной группы: колла или ставки. */
  const inputs = useMemo((): EquityInput[] => {
    if (!hand || totalWeight(incoming) === 0) return []
    const against = (villain: Range): EquityInput => ({ hero: hand, villain, board, dead })
    const group = groups?.[mode === 'bet' ? CALL : RAISE]
    return group && totalWeight(group) > 0 ? [against(incoming), against(group)] : [against(incoming)]
  }, [hand, board, dead, incoming, groups, mode])
  const { replies, stale, failure } = useJobs('equity', inputs)
  const ready = !stale && replies.length === inputs.length && replies.every((reply) => reply?.done)
  const whole = ready ? replies[0]?.result?.equity : undefined
  const versusGroup = ready ? replies[1]?.result?.equity : undefined

  const lines: Line[] = []
  let hint: string | null = null
  if (pot === null || bet === null) hint = 'Введи банк до ставки и размер ставки в любых единицах.'
  else if (mode === 'bet') {
    lines.push({ label: 'Блефу нужно фолдов', value: percent(foldsNeeded(pot, bet) * 100) })
    const total = totalWeight(incoming)
    if (!groups || total === 0) hint = 'Отметь справа, с чем оппонент коллирует и рейзит: остальное считается фолдом.'
    else if (totalWeight(groups[CHECK]) > 0) {
      hint = 'На ставку нельзя ответить чеком: оставь только «Бет / рейз» и «Колл».'
    } else {
      const calls = totalWeight(groups[CALL]) / total
      const raises = totalWeight(groups[RAISE]) / total
      const folds = Math.max(0, 1 - calls - raises)
      const bluff = bluffEv(pot, bet, folds)
      lines.push({
        label: 'Он фолдит',
        value: percent(folds * 100),
        note: `${bluff >= 0 ? 'блефу хватает' : 'для блефа мало'}, ${signed(bluff)}`
      })
      if (!hand) hint = 'Выбери свою руку, чтобы сравнить ставку с чеком.'
      else if (whole !== undefined && (calls === 0 || versusGroup !== undefined)) {
        const betting = betEv(pot, bet, { folds, calls, raises }, versusGroup ?? 0)
        const checking = checkEv(pot, whole)
        const difference = betting - checking
        lines.push({
          label: `${handLabel}: ставка / чек`,
          value: `${signed(betting)} / ${signed(checking)}`,
          note:
            Math.abs(difference) < pot * CLOSE ? 'почти одинаково' : difference > 0 ? 'лучше ставить' : 'лучше чек'
        })
      }
    }
  } else {
    lines.push({ label: 'Для колла нужно эквити', value: percent(equityNeeded(pot, bet) * 100) })
    if (!hand) hint = 'Выбери свою руку, чтобы увидеть, хватает ли эквити.'
    else {
      const equity = inputs.length > 1 ? versusGroup : whole
      if (equity !== undefined) {
        const calling = callEv(pot, bet, equity)
        lines.push({
          label: inputs.length > 1 ? `${handLabel} против его ставок` : `${handLabel} против всех его рук`,
          value: percent(equity * 100),
          note: `${calling >= 0 ? 'хватает' : 'не хватает'}, колл ${signed(calling)}`
        })
      }
      if (inputs.length === 1) hint = 'Точнее будет, если отметить в «Бет / рейз», чем он ставит.'
    }
  }

  return (
    <section className="panel odds">
      <header className="panel-head">
        <h2>Ставка</h2>
        <div className="segmented" role="group" aria-label="Кто ставит">
          <button aria-pressed={mode === 'bet'} onClick={() => setMode('bet')}>
            Ставлю я
          </button>
          <button aria-pressed={mode === 'call'} onClick={() => setMode('call')}>
            Ставит он
          </button>
        </div>
      </header>
      <div className="amounts">
        <label>
          Банк
          <input inputMode="decimal" aria-label="Банк до ставки" value={potText} onChange={(e) => setPotText(e.target.value)} />
        </label>
        <label>
          Ставка
          <input inputMode="decimal" aria-label="Размер ставки" value={betText} onChange={(e) => setBetText(e.target.value)} />
        </label>
        <span className="segmented">
          {SIZES.map(({ label, part }) => (
            <button
              key={label}
              title={`${Math.round(part * 100)}% банка`}
              disabled={pot === null}
              onClick={() => pot !== null && setBetText(amountText(pot * part))}
            >
              {label}
            </button>
          ))}
        </span>
      </div>
      {lines.length > 0 && (
        <table className="odds-lines">
          <tbody>
            {lines.map(({ label, value, note }) => (
              <tr key={label}>
                <td>{label}</td>
                <td>
                  <strong>{value}</strong>
                </td>
                <td className="muted">{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {failure && <p className="error">Расчёт не работает: {failure}</p>}
      {hint && <p className="muted small">{hint}</p>}
      {!hint && lines.length > 1 && (
        <p
          className="muted small"
          title={
            mode === 'bet'
              ? 'Ставка: фолд отдаёт банк, при колле руки доходят до вскрытия, на рейз ты сдаёшься. Чек: сразу вскрытие.'
              : 'После колла руки доходят до вскрытия без новых ставок.'
          }
        >
          Средний выигрыш в тех же единицах{board.length === 5 ? '.' : ', если дальше без ставок.'}
        </p>
      )}
    </section>
  )
}
