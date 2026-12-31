import { COMBO_COUNT, COMBO_HI, COMBO_LO, type Card } from './cards.ts'
import { CATEGORIES, classify, describeBoard } from './classify.ts'
import { totalWeight, type Range } from './range.ts'

export const POSTFLOP = ['flop', 'turn', 'river'] as const
export type PostflopStreet = (typeof POSTFLOP)[number]

/** Маска выбранных категорий на каждой улице; 0 — фильтра нет, проходят все руки. */
export type Filters = Record<PostflopStreet, number>
export const NO_FILTERS: Filters = { flop: 0, turn: 0, river: 0 }

export interface StreetResult {
  street: PostflopStreet
  /** Диапазон, с которым пришли на улицу (без комбинаций, занятых доской). */
  incoming: Range
  /** Диапазон после фильтра улицы. */
  passing: Range
  /** Маска категорий каждой комбинации; для занятых доской — 0. */
  masks: Uint32Array
  /** Комбинаций в каждой категории, в порядке CATEGORIES. */
  counts: number[]
  total: number
  passingTotal: number
}

/**
 * Проводит диапазон по улицам: на каждой убирает занятые доской комбинации,
 * считает категории и пропускает дальше только прошедшие фильтр.
 */
export function analyze(range: Range, board: readonly Card[], filters: Filters): StreetResult[] {
  const results: StreetResult[] = []
  let current = range

  for (let i = 0; i < POSTFLOP.length && board.length >= i + 3; i++) {
    const street = POSTFLOP[i]
    const cards = board.slice(0, i + 3)
    const info = describeBoard(cards)
    const onBoard = new Uint8Array(52)
    for (const card of cards) onBoard[card] = 1

    const filter = filters[street]
    const incoming = new Float64Array(COMBO_COUNT)
    const passing = new Float64Array(COMBO_COUNT)
    const masks = new Uint32Array(COMBO_COUNT)
    const counts = new Array<number>(CATEGORIES.length).fill(0)

    for (let combo = 0; combo < COMBO_COUNT; combo++) {
      const a = COMBO_HI[combo]
      const b = COMBO_LO[combo]
      if (onBoard[a] || onBoard[b]) continue
      const weight = current[combo]
      if (weight === 0) continue
      const mask = classify(a, b, info)
      masks[combo] = mask
      incoming[combo] = weight
      if (filter === 0 || (mask & filter) !== 0) passing[combo] = weight
      for (let bit = 0; bit < counts.length; bit++) if (mask & (1 << bit)) counts[bit] += weight
    }

    results.push({
      street,
      incoming,
      passing,
      masks,
      counts,
      total: totalWeight(incoming),
      passingTotal: totalWeight(passing)
    })
    current = passing
  }
  return results
}
