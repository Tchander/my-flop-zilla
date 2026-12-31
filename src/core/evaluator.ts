import { rankOf, suitOf, type Card } from './cards.ts'

/** Ранг покерной руки, от слабейшей к сильнейшей. */
export const HandRank = {
  HighCard: 0,
  Pair: 1,
  TwoPair: 2,
  Trips: 3,
  Straight: 4,
  Flush: 5,
  FullHouse: 6,
  Quads: 7,
  StraightFlush: 8
} as const
export type HandRank = (typeof HandRank)[keyof typeof HandRank]

const MASKS = 1 << 13

/** Старшая карта стрита в маске рангов плюс один; 0 — стрита нет. Колесо A-5 даёт 4 (пятёрка). */
const STRAIGHT_TOP = new Uint8Array(MASKS)
const POPCOUNT = new Uint8Array(MASKS)
/** Старший ранг в маске (для пустой маски 0). */
const TOP_RANK = new Uint8Array(MASKS)

for (let mask = 1; mask < MASKS; mask++) {
  POPCOUNT[mask] = POPCOUNT[mask >> 1] + (mask & 1)
  TOP_RANK[mask] = 31 - Math.clz32(mask)
  // Сдвиг на 1 освобождает место для туза в роли единицы.
  const withLowAce = (mask << 1) | (mask >> 12)
  for (let top = 13; top >= 4; top--) {
    if (((withLowAce >> (top - 4)) & 31) === 31) {
      STRAIGHT_TOP[mask] = top
      break
    }
  }
}

export const straightTop = (rankMask: number): number => STRAIGHT_TOP[rankMask]
export const popcount = (rankMask: number): number => POPCOUNT[rankMask]

/** Упаковывает `count` старших рангов маски по 4 бита, начиная со старшего. */
function packTop(mask: number, count: number): number {
  let packed = 0
  for (let i = 0; i < count; i++) {
    const top = TOP_RANK[mask]
    packed = (packed << 4) | top
    mask &= ~(1 << top)
  }
  return packed
}

/**
 * Сила лучшей пятикарточной руки по четырём маскам рангов (по одной на масть).
 * Больше число — сильнее рука, равные числа — делёж. Старшие биты (value >> 20) — HandRank.
 * Рассчитано на 5–7 карт; для 3–4 карт корректны только пары, сеты и каре.
 */
export function evaluateMasks(c: number, d: number, h: number, s: number): number {
  const any = c | d | h | s

  const flush =
    POPCOUNT[c] >= 5 ? c : POPCOUNT[d] >= 5 ? d : POPCOUNT[h] >= 5 ? h : POPCOUNT[s] >= 5 ? s : 0
  if (flush && STRAIGHT_TOP[flush]) return (HandRank.StraightFlush << 20) | STRAIGHT_TOP[flush]

  const quads = c & d & h & s
  if (quads) {
    const q = TOP_RANK[quads]
    return (HandRank.Quads << 20) | (q << 4) | TOP_RANK[any & ~(1 << q)]
  }

  const atLeastTwo = (c & d) | (c & h) | (c & s) | (d & h) | (d & s) | (h & s)
  const trips = (c & d & h) | (c & d & s) | (c & h & s) | (d & h & s)
  if (trips) {
    const t = TOP_RANK[trips]
    const pairs = atLeastTwo & ~(1 << t)
    if (pairs) return (HandRank.FullHouse << 20) | (t << 4) | TOP_RANK[pairs]
  }

  if (flush) return (HandRank.Flush << 20) | packTop(flush, 5)
  if (STRAIGHT_TOP[any]) return (HandRank.Straight << 20) | STRAIGHT_TOP[any]

  if (trips) {
    const t = TOP_RANK[trips]
    return (HandRank.Trips << 20) | (t << 8) | packTop(any & ~(1 << t), 2)
  }
  if (atLeastTwo) {
    const p1 = TOP_RANK[atLeastTwo]
    const rest = atLeastTwo & ~(1 << p1)
    if (rest) {
      const p2 = TOP_RANK[rest]
      const kicker = TOP_RANK[any & ~(1 << p1) & ~(1 << p2)]
      return (HandRank.TwoPair << 20) | (p1 << 8) | (p2 << 4) | kicker
    }
    return (HandRank.Pair << 20) | (p1 << 12) | packTop(any & ~(1 << p1), 3)
  }
  return packTop(any, 5)
}

export function evaluate(cards: readonly Card[]): number {
  const masks = [0, 0, 0, 0]
  for (const card of cards) masks[suitOf(card)] |= 1 << rankOf(card)
  return evaluateMasks(masks[0], masks[1], masks[2], masks[3])
}

export const handRank = (value: number): HandRank => (value >> 20) as HandRank
