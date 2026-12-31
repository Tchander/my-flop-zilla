import { RANKS, SUIT_SYMBOLS, cardLabel, makeCard, rankOf, suitOf, type Card } from '../../core/cards.ts'
import {
  EMPTY_TABLE,
  handCards,
  hasRoom,
  placeCard,
  randomFlop,
  randomNextCard,
  removeCard,
  usedCards,
  type Place,
  type Table
} from '../../core/table.ts'

interface Props {
  table: Table
  onChange: (table: Table) => void
  /** Куда попадёт следующая карта из колоды. */
  target: Place
  onTarget: (place: Place) => void
}

const SUIT_CLASS = ['clubs', 'diamonds', 'hearts', 'spades']
/** Пики, червы, бубны, трефы. */
const SUIT_ORDER = [3, 2, 1, 0]
const PLACES: { place: Place; label: string }[] = [
  { place: 'board', label: 'Доска' },
  { place: 'hand', label: 'Моя рука' },
  { place: 'dead', label: 'Мёртвые' }
]

export function CardsPanel({ table, onChange, target, onTarget }: Props): React.JSX.Element {
  const used = usedCards(table)
  const free = table.board.indexOf(null)

  const remove = (card: Card): void => onChange(removeCard(table, card))
  const place = (card: Card): void => {
    const next = placeCard(table, card, target)
    onChange(next)
    // Рука собрана — дальше обычно раздают доску.
    if (target === 'hand' && handCards(next).length === 2) onTarget('board')
  }

  const slot = (card: Card | null, key: number, where: Place, isNext: boolean, size: string): React.JSX.Element =>
    card === null ? (
      <button
        key={key}
        className={`${size} empty${isNext && target === where ? ' next' : ''}`}
        aria-label={where === 'board' ? 'Пустое место на доске' : 'Пустое место в руке'}
        onClick={() => onTarget(where)}
      />
    ) : (
      <button
        key={key}
        className={`${size} ${SUIT_CLASS[suitOf(card)]}`}
        title="Убрать карту"
        aria-label={`Убрать ${cardLabel(card)}`}
        onClick={() => remove(card)}
      >
        <span>{RANKS[rankOf(card)]}</span>
        <span className="suit">{SUIT_SYMBOLS[suitOf(card)]}</span>
      </button>
    )

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Карты</h2>
        <span className="random muted">
          <span>случайный:</span>
          <button className="quiet" aria-label="Случайный флоп" onClick={() => onChange(randomFlop(table))}>
            флоп
          </button>
          <button
            className="quiet"
            aria-label={free === 4 ? 'Случайный ривер' : 'Случайный тёрн'}
            disabled={free < 3}
            onClick={() => onChange(randomNextCard(table))}
          >
            {free === 4 ? 'ривер' : 'тёрн'}
          </button>
        </span>
        <button className="quiet" onClick={() => onChange(EMPTY_TABLE)} disabled={used.length === 0}>
          Очистить
        </button>
      </header>

      <div className="known">
        <div className="slots">
          {[
            { name: 'Флоп', from: 0, to: 3 },
            { name: 'Тёрн', from: 3, to: 4 },
            { name: 'Ривер', from: 4, to: 5 }
          ].map(({ name, from, to }) => (
            <div key={name} className="slot-group" style={{ gridColumn: `span ${to - from}` }}>
              <div className="slot-row">
                {table.board
                  .slice(from, to)
                  .map((card, i) => slot(card, i, 'board', from + i === free, 'big-card'))}
              </div>
              <span className="muted small">{name}</span>
            </div>
          ))}
        </div>
        <div className="hand">
          <div className="slot-row">
            {table.hand.map((card, i) => slot(card, i, 'hand', i === table.hand.indexOf(null), 'mid-card'))}
          </div>
          <span className="muted small">Моя рука</span>
        </div>
      </div>

      <div className="target" role="group" aria-label="Куда класть карту">
        <span className="muted">Класть в</span>
        <div className="segmented">
          {PLACES.map(({ place: option, label }) => (
            <button key={option} aria-pressed={target === option} onClick={() => onTarget(option)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {(table.dead.length > 0 || target === 'dead') && (
        <div className="slot-row wrap dead">
          <span className="muted small" title="Карты, которых точно нет ни у кого и в колоде">
            Мёртвые:
          </span>
          {table.dead.map((card) => slot(card, card, 'dead', false, 'small-card'))}
          {table.dead.length === 0 && <span className="muted small">выбери карты ниже</span>}
        </div>
      )}

      <div className="picker">
        {SUIT_ORDER.map((suit) =>
          Array.from({ length: 13 }, (_, i) => {
            const card = makeCard(12 - i, suit)
            const isUsed = used.includes(card)
            return (
              <button
                key={card}
                className={`small-card ${SUIT_CLASS[suit]}${isUsed ? ' used' : ''}`}
                aria-label={cardLabel(card)}
                aria-pressed={isUsed}
                disabled={!isUsed && !hasRoom(table, target)}
                onClick={() => (isUsed ? remove(card) : place(card))}
              >
                <span>{RANKS[rankOf(card)]}</span>
                <span className="suit">{SUIT_SYMBOLS[suit]}</span>
              </button>
            )
          })
        )}
      </div>
    </section>
  )
}
