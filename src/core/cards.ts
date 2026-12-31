/**
 * Карта — число 0..51: ранг * 4 + масть.
 * Ранг: 0 = двойка … 12 = туз. Масть: 0 = трефы, 1 = бубны, 2 = червы, 3 = пики.
 */
export type Card = number

export const RANKS = '23456789TJQKA'
export const SUITS = 'cdhs'
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'] as const

export const ACE = 12
export const DECK_SIZE = 52
/** Число сочетаний из 52 карт по 2. */
export const COMBO_COUNT = 1326

export const makeCard = (rank: number, suit: number): Card => rank * 4 + suit
export const rankOf = (card: Card): number => card >> 2
export const suitOf = (card: Card): number => card & 3

export function cardToString(card: Card): string {
  return RANKS[rankOf(card)] + SUITS[suitOf(card)]
}

export function parseCard(text: string): Card | null {
  if (text.length !== 2) return null
  const rank = RANKS.indexOf(text[0].toUpperCase())
  const suit = SUITS.indexOf(text[1].toLowerCase())
  return rank < 0 || suit < 0 ? null : makeCard(rank, suit)
}

/** Разбирает строку вида "Ks 7d 2c" или "Ks7d2c". Бросает ошибку на неверной записи. */
export function parseCards(text: string): Card[] {
  const compact = text.replace(/\s+/g, '')
  const cards: Card[] = []
  for (let i = 0; i < compact.length; i += 2) {
    const card = parseCard(compact.slice(i, i + 2))
    if (card === null) throw new Error(`Непонятная карта: ${compact.slice(i, i + 2)}`)
    cards.push(card)
  }
  return cards
}

/** Номер комбинации из двух разных карт, 0..1325. Порядок карт не важен. */
export function comboIndex(a: Card, b: Card): number {
  const hi = a > b ? a : b
  const lo = a > b ? b : a
  return (hi * (hi - 1)) / 2 + lo
}

/** Карты комбинации по её номеру: старшая и младшая. */
export const COMBO_HI = new Uint8Array(COMBO_COUNT)
export const COMBO_LO = new Uint8Array(COMBO_COUNT)
for (let hi = 1; hi < DECK_SIZE; hi++) {
  for (let lo = 0; lo < hi; lo++) {
    const i = comboIndex(hi, lo)
    COMBO_HI[i] = hi
    COMBO_LO[i] = lo
  }
}

export function comboToString(combo: number): string {
  return cardToString(COMBO_HI[combo]) + cardToString(COMBO_LO[combo])
}

/** Карта для показа: "K♠". */
export const cardLabel = (card: Card): string => RANKS[rankOf(card)] + SUIT_SYMBOLS[suitOf(card)]
