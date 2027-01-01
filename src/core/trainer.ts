import { COMBO_CELL, CELL_COMBOS, CELL_COUNT, CELL_NAMES, GRID, type Range } from './range.ts'
import { splitOf } from './chart.ts'

/** Сколько раз рука в этом чарте была разыграна верно и неверно. */
export interface HandRecord {
  chart: string
  hand: string
  right: number
  wrong: number
  /** Верных ответов подряд; ошибка обнуляет. */
  streak: number
}

/** Столько верных ответов подряд — и рука после ошибок считается выученной. */
export const LEARNED = 3

export const isWeak = ({ wrong, streak }: HandRecord): boolean => wrong > 0 && streak < LEARNED

export type Verdict = 'right' | 'mixed' | 'wrong'

/** Оценивает ответ: действие с частотой от 50% — верно, реже — допустимо, с нулевой — ошибка. */
export function judge(split: readonly number[], action: number): Verdict {
  const share = split[action]
  if (share <= 0) return 'wrong'
  return share >= 0.5 ? 'right' : 'mixed'
}

export function updateRecord(
  records: readonly HandRecord[],
  chart: string,
  hand: string,
  isRight: boolean
): HandRecord[] {
  const index = records.findIndex((record) => record.chart === chart && record.hand === hand)
  const old = records[index] ?? { chart, hand, right: 0, wrong: 0, streak: 0 }
  const next: HandRecord = isRight
    ? { ...old, right: old.right + 1, streak: old.streak + 1 }
    : { ...old, wrong: old.wrong + 1, streak: 0 }
  return index < 0 ? [...records, next] : records.map((record, i) => (i === index ? next : record))
}

/**
 * Как часто спрашивать каждую клетку. Чаще всего — границы чарта, где соседняя рука
 * играется иначе; очевидный мусор редко. Руки с ошибками повторяются, пока не выучены.
 * Если задано открытие, спрашиваются только открытые руки.
 */
export function cellWeights(
  ranges: readonly Range[],
  records: readonly HandRecord[],
  opening: Range | null = null
): number[] {
  const isOpened = CELL_COMBOS.map((combos) => !opening || combos.some((combo) => opening[combo] > 0))
  const splits = CELL_COMBOS.map((combos) => splitOf(ranges, combos[0]))
  const fold = ranges.length
  const byHand = new Map(records.map((record) => [record.hand, record]))

  return Array.from({ length: CELL_COUNT }, (_, cell) => {
    if (!isOpened[cell]) return 0
    const row = Math.floor(cell / GRID)
    const col = cell % GRID
    const neighbours = [
      row > 0 && cell - GRID,
      row < GRID - 1 && cell + GRID,
      col > 0 && cell - 1,
      col < GRID - 1 && cell + 1,
      // Пары и коннекторы соседствуют по диагонали: 77 и 66, T9s и 98s.
      row > 0 && col > 0 && cell - GRID - 1,
      row < GRID - 1 && col < GRID - 1 && cell + GRID + 1
    ].filter((other): other is number => other !== false && isOpened[other])
    const isEdge = neighbours.some((other) => splits[other].some((share, i) => share !== splits[cell][i]))
    const base = isEdge ? 6 : splits[cell][fold] === 1 ? 0.5 : 2

    const record = byHand.get(CELL_NAMES[cell])
    if (!record) return base
    if (isWeak(record)) return base + (18 * Math.min(record.wrong, 3)) / (record.streak + 1)
    return record.streak >= LEARNED ? base / 2 : base
  })
}

/** Случайная комбинация с учётом весов клеток; `recent` — клетки, которые только что спрашивали. */
export function pickCombo(
  weights: readonly number[],
  recent: readonly number[],
  opening: Range | null = null,
  random = Math.random
): number {
  const rest = weights.map((weight, cell) => (recent.includes(cell) ? 0 : weight))
  // В крошечном чарте могли остаться только недавние руки.
  const allowed = rest.some((weight) => weight > 0) ? rest : weights
  let point = random() * allowed.reduce((sum, weight) => sum + weight, 0)
  let cell = allowed.findIndex((weight) => (point -= weight) < 0)
  if (cell < 0) cell = allowed.findLastIndex((weight) => weight > 0)
  const combos = CELL_COMBOS[cell].filter((combo) => !opening || opening[combo] > 0)
  return combos[Math.floor(random() * combos.length)]
}

export const handOf = (combo: number): string => CELL_NAMES[COMBO_CELL[combo]]

export function readRecord(item: unknown): HandRecord | null {
  if (typeof item !== 'object' || item === null) return null
  const { chart, hand, right, wrong, streak } = item as Record<string, unknown>
  const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0
  if (typeof chart !== 'string' || typeof hand !== 'string' || !CELL_NAMES.includes(hand)) return null
  return isCount(right) && isCount(wrong) && isCount(streak) ? { chart, hand, right, wrong, streak } : null
}
