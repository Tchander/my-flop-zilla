import { DECK_SIZE, type Card } from './cards.ts'

type Slots = readonly (Card | null)[]

/** Все известные карты. Одна карта лежит только в одном месте. */
export interface Table {
  /** Флоп (3 места), тёрн и ривер. */
  board: Slots
  hand: Slots
  dead: readonly Card[]
}
export type Place = keyof Table

export const EMPTY_TABLE: Table = { board: [null, null, null, null, null], hand: [null, null], dead: [] }
/** Двадцать карт — это десять сброшенных рук; больше за столом не бывает. */
export const MAX_DEAD = 20

const isCard = (card: Card | null): card is Card => card !== null

/** Карты доски подряд с начала, до первого пустого места. */
export function dealtBoard({ board }: Table): Card[] {
  const gap = board.indexOf(null)
  return board.slice(0, gap < 0 ? board.length : gap) as Card[]
}

export const handCards = ({ hand }: Table): Card[] => hand.filter(isCard)
export const usedCards = ({ board, hand, dead }: Table): Card[] => [...board, ...hand, ...dead].filter(isCard)

export const hasRoom = (table: Table, place: Place): boolean =>
  place === 'dead' ? table.dead.length < MAX_DEAD : table[place].includes(null)

export function removeCard(table: Table, card: Card): Table {
  const free = (slots: Slots): Slots => slots.map((c) => (c === card ? null : c))
  return { board: free(table.board), hand: free(table.hand), dead: table.dead.filter((c) => c !== card) }
}

/** Кладёт карту на первое свободное место, забирая её оттуда, где она лежала. */
export function placeCard(table: Table, card: Card, place: Place): Table {
  const next = removeCard(table, card)
  if (!hasRoom(next, place)) return table
  if (place === 'dead') return { ...next, dead: [...next.dead, card] }
  const slot = next[place].indexOf(null)
  return { ...next, [place]: next[place].map((c, i) => (i === slot ? card : c)) }
}

function drawRandom(count: number, taken: readonly Card[], random: () => number): Card[] {
  const deck = Array.from({ length: DECK_SIZE }, (_, card) => card).filter((card) => !taken.includes(card))
  return Array.from({ length: count }, () => deck.splice(Math.floor(random() * deck.length), 1)[0])
}

/** Новый флоп из карт, которых нет в руке и среди мёртвых; тёрн и ривер убираются. */
export function randomFlop(table: Table, random = Math.random): Table {
  const cleared = { ...table, board: EMPTY_TABLE.board }
  return { ...table, board: [...drawRandom(3, usedCards(cleared), random), null, null] }
}

export const randomNextCard = (table: Table, random = Math.random): Table =>
  placeCard(table, drawRandom(1, usedCards(table), random)[0], 'board')
