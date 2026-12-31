import { COMBO_COUNT, COMBO_HI, COMBO_LO, RANKS, comboIndex, rankOf, suitOf, type Card } from './cards.ts'
import { HAND_RANKING } from './ranking.ts'

/**
 * Диапазон — вес от 0 до 1 для каждой из 1326 комбинаций.
 * Вес 0,5 значит, что рука входит в диапазон в половине случаев.
 */
export type Range = Float64Array

export const GRID = 13
export const CELL_COUNT = GRID * GRID

export const emptyRange = (): Range => new Float64Array(COMBO_COUNT)

/**
 * Клетка матрицы: строка * 13 + столбец, счёт от тузов.
 * Выше диагонали одномастные руки, ниже — разномастные, на диагонали пары.
 */
export function cellOf(rankA: number, rankB: number, suited: boolean): number {
  const hi = GRID - 1 - Math.max(rankA, rankB)
  const lo = GRID - 1 - Math.min(rankA, rankB)
  return suited ? hi * GRID + lo : lo * GRID + hi
}

export const COMBO_CELL = new Uint8Array(COMBO_COUNT)
export const CELL_COMBOS: number[][] = Array.from({ length: CELL_COUNT }, () => [])
for (let i = 0; i < COMBO_COUNT; i++) {
  const a = COMBO_HI[i]
  const b = COMBO_LO[i]
  const cell = cellOf(rankOf(a), rankOf(b), suitOf(a) === suitOf(b))
  COMBO_CELL[i] = cell
  CELL_COMBOS[cell].push(i)
}

export const CELL_NAMES: string[] = Array.from({ length: CELL_COUNT }, (_, cell) => {
  const row = Math.floor(cell / GRID)
  const col = cell % GRID
  const hi = RANKS[GRID - 1 - Math.min(row, col)]
  const lo = RANKS[GRID - 1 - Math.max(row, col)]
  return hi + lo + (row === col ? '' : col > row ? 's' : 'o')
})

export function setCell(range: Range, cell: number, weight: number): void {
  for (const combo of CELL_COMBOS[cell]) range[combo] = weight
}

export function totalWeight(range: Range): number {
  let sum = 0
  for (let i = 0; i < range.length; i++) sum += range[i]
  return sum
}

/** Сумма весов комбинаций в каждой из 169 клеток. */
export function weightByCell(range: Range): Float64Array {
  const cells = new Float64Array(CELL_COUNT)
  for (let i = 0; i < range.length; i++) cells[COMBO_CELL[i]] += range[i]
  return cells
}

/** Сильнейшие руки по рейтингу, суммарно как можно ближе к заданной доле всех рук. */
export function topRange(percent: number): Range {
  const range = emptyRange()
  const target = (percent / 100) * COMBO_COUNT
  let taken = 0
  for (const name of HAND_RANKING) {
    const cell = CELL_NAMES.indexOf(name)
    const size = CELL_COMBOS[cell].length
    if (taken + size / 2 > target) break
    setCell(range, cell, 1)
    taken += size
  }
  return range
}

/** Копия диапазона без комбинаций, в которых есть хотя бы одна из этих карт. */
export function withoutCards(range: Range, cards: readonly Card[]): Range {
  if (cards.length === 0) return range
  return range.map((weight, combo) =>
    cards.includes(COMBO_HI[combo]) || cards.includes(COMBO_LO[combo]) ? 0 : weight
  )
}

/** Диапазон из одной конкретной руки. */
export function singleHand(a: Card, b: Card): Range {
  const range = emptyRange()
  range[comboIndex(a, b)] = 1
  return range
}
