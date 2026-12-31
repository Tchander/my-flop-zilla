import { DECK_SIZE, RANKS, SUIT_SYMBOLS, makeCard, rankOf, suitOf, type Card } from '../../core/cards.ts'

/** Флоп (3 места), тёрн и ривер. */
export type BoardSlots = readonly (Card | null)[]

interface Props {
  board: BoardSlots
  onChange: (board: BoardSlots) => void
}

const SUIT_CLASS = ['clubs', 'diamonds', 'hearts', 'spades']
/** Пики, червы, бубны, трефы. */
const SUIT_ORDER = [3, 2, 1, 0]
const SLOT_NAMES = ['Флоп', 'Флоп', 'Флоп', 'Тёрн', 'Ривер']

const label = (card: Card): string => RANKS[rankOf(card)] + SUIT_SYMBOLS[suitOf(card)]

function drawRandom(count: number, taken: BoardSlots): Card[] {
  const deck = Array.from({ length: DECK_SIZE }, (_, card) => card).filter((card) => !taken.includes(card))
  return Array.from({ length: count }, () => deck.splice(Math.floor(Math.random() * deck.length), 1)[0])
}

export function BoardPanel({ board, onChange }: Props): React.JSX.Element {
  const free = board.indexOf(null)
  const put = (slot: number, card: Card | null): void =>
    onChange(board.map((current, i) => (i === slot ? card : current)))
  const nextName = free < 0 ? null : SLOT_NAMES[free]

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Доска</h2>
        <span className="muted">{nextName ? `Дальше: ${nextName.toLowerCase()}` : 'Все карты открыты'}</span>
        <button className="quiet" onClick={() => onChange(board.map(() => null))} disabled={board.every((c) => c === null)}>
          Очистить
        </button>
      </header>

      <div className="slots">
        {board.map((card, slot) => (
          <div key={slot} className={slot >= 3 ? 'slot apart' : 'slot'}>
            {card === null ? (
              <div className={slot === free ? 'big-card empty next' : 'big-card empty'} />
            ) : (
              <button
                className={`big-card ${SUIT_CLASS[suitOf(card)]}`}
                title="Убрать карту"
                aria-label={`Убрать ${label(card)}`}
                onClick={() => put(slot, null)}
              >
                <span>{RANKS[rankOf(card)]}</span>
                <span className="suit">{SUIT_SYMBOLS[suitOf(card)]}</span>
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="slot-names" aria-hidden="true">
        <span>Флоп</span>
        <span>Тёрн</span>
        <span>Ривер</span>
      </div>

      <div className="buttons">
        <button onClick={() => onChange([...drawRandom(3, []), null, null])}>Случайный флоп</button>
        <button
          disabled={free < 3}
          onClick={() => put(free, drawRandom(1, board)[0])}
        >
          {free === 4 ? 'Случайный ривер' : 'Случайный тёрн'}
        </button>
      </div>

      <div className="picker">
        {SUIT_ORDER.map((suit) =>
          Array.from({ length: 13 }, (_, i) => {
            const card = makeCard(12 - i, suit)
            const slot = board.indexOf(card)
            return (
              <button
                key={card}
                className={`small-card ${SUIT_CLASS[suit]}${slot >= 0 ? ' used' : ''}`}
                aria-label={label(card)}
                aria-pressed={slot >= 0}
                disabled={slot < 0 && free < 0}
                onClick={() => (slot >= 0 ? put(slot, null) : put(free, card))}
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
