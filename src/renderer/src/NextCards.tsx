import { useMemo, useState } from 'react'
import { RANKS, SUIT_SYMBOLS, cardLabel, makeCard, type Card } from '../../core/cards.ts'
import type { EquityInput } from '../../core/equity.ts'
import { percent, signed } from './format.ts'
import { useJobs } from './useJobs.ts'

/** Пики, червы, бубны, трефы. */
const SUIT_ORDER = [3, 2, 1, 0]
/** Меньший разброс не растягиваем на всю шкалу, чтобы мелочи не выглядели важными. */
const MIN_SCALE = 0.05
const LISTED = 6

/** «Hotness»: каким станет моё эквити после каждой возможной следующей карты. */
export function NextCards({ input }: { input: EquityInput }): React.JSX.Element {
  const inputs = useMemo(() => [input], [input])
  const { replies, stale, failure } = useJobs('next', inputs)
  const [picked, setPicked] = useState<Card | null>(null)
  const result = replies[0]?.result

  if (failure) return <p className="error">Расчёт не работает: {failure}</p>
  if (!result) return <p className="muted">{replies[0]?.done ? 'Нет совместимых рук.' : 'Считаю…'}</p>

  const byCard = new Map(result.cards.map(({ card, equity }) => [card, equity]))
  const scale = Math.max(MIN_SCALE, ...result.cards.map(({ equity }) => Math.abs(equity - result.equity)))
  const sorted = [...result.cards].sort((a, b) => b.equity - a.equity)
  const pickedEquity = picked === null ? undefined : byCard.get(picked)
  const list = (cards: typeof sorted): React.JSX.Element => (
    <ul>
      {cards.map(({ card, equity }) => (
        <li key={card}>
          {cardLabel(card)} <strong>{percent(equity * 100)}</strong>{' '}
          <span className="muted">{signed((equity - result.equity) * 100)}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <div className={stale ? 'next-cards pending' : 'next-cards'}>
      <p>
        Моё эквити сейчас <strong>{percent(result.equity * 100)}</strong>. В клетке — каким оно станет, если выйдет эта
        карта, в процентах.
      </p>
      <table className="heat">
        <thead>
          <tr>
            <th />
            {[...RANKS].reverse().map((rank) => (
              <th key={rank}>{rank}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SUIT_ORDER.map((suit) => (
            <tr key={suit}>
              <th>{SUIT_SYMBOLS[suit]}</th>
              {Array.from({ length: 13 }, (_, i) => {
                const card = makeCard(12 - i, suit)
                const equity = byCard.get(card)
                if (equity === undefined) return <td key={card} className="missing" title={`${cardLabel(card)} уже известна`} />
                const change = equity - result.equity
                return (
                  <td
                    key={card}
                    tabIndex={0}
                    aria-label={`${cardLabel(card)}: ${percent(equity * 100)}`}
                    className={change >= 0 ? 'better' : 'worse'}
                    style={{ '--strength': `${Math.round((Math.abs(change) / scale) * 100)}%` } as React.CSSProperties}
                    onPointerEnter={() => setPicked(card)}
                    onPointerLeave={() => setPicked(null)}
                    onFocus={() => setPicked(card)}
                    onBlur={() => setPicked(null)}
                  >
                    {Math.round(equity * 100)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="scale">
        <span>{signed(-scale * 100)} хуже для меня</span>
        <i />
        <span>лучше для меня {signed(scale * 100)}</span>
      </div>
      <p className="picked" aria-live="polite">
        {picked !== null && pickedEquity !== undefined ? (
          <>
            {cardLabel(picked)}: <strong>{percent(pickedEquity * 100)}</strong>, изменение{' '}
            {signed((pickedEquity - result.equity) * 100)}
          </>
        ) : (
          <span className="muted">Наведи на карту, чтобы увидеть точное значение.</span>
        )}
      </p>
      <div className="extremes">
        <div>
          <h3>Лучшие для меня</h3>
          {list(sorted.slice(0, LISTED))}
        </div>
        <div>
          <h3>Худшие для меня</h3>
          {list(sorted.slice(-LISTED).reverse())}
        </div>
      </div>
    </div>
  )
}
