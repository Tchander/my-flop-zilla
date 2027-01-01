import { COMBO_COUNT } from './cards.ts'
import { formatRange, parseRange } from './notation.ts'
import { CELL_COMBOS, CELL_COUNT, CELL_NAMES, GRID, cellOf, type Range } from './range.ts'

/** Вид спота задаёт набор действий. Пас нигде не хранится: это всё, что не занято действиями. */
export const SPOTS = [
  { id: 'open', title: 'Открытие', hint: 'До тебя все спасовали', actions: ['Рейз'] },
  { id: 'openOrLimp', title: 'Открытие с лимпом', hint: 'До тебя все спасовали', actions: ['Рейз', 'Лимп'] },
  { id: 'vsOpen', title: 'Против рейза', hint: 'Перед тобой рейз', actions: ['3-бет', 'Колл'] },
  { id: 'vs3bet', title: 'Против 3-бета', hint: 'Ты открылся и получил 3-бет', actions: ['4-бет', 'Колл'] }
] as const
export type SpotId = (typeof SPOTS)[number]['id']
export const FOLD = 'Пас'

/** Чарт спота: для каждого действия запись диапазона, понятная parseRange. */
export interface Chart {
  id: string
  name: string
  spot: SpotId
  /** В порядке действий спота. Веса одной руки в сумме не больше 1. */
  actions: string[]
}

export const spotOf = (id: SpotId): (typeof SPOTS)[number] => SPOTS.find((spot) => spot.id === id)!
export const actionNames = (chart: Pick<Chart, 'spot'>): readonly string[] => spotOf(chart.spot).actions
export const actionRanges = (chart: Pick<Chart, 'actions'>): Range[] =>
  chart.actions.map((text) => parseRange(text).range)

const tidy = (value: number): number => Math.round(value * 1e4) / 1e4

/**
 * Заменяет руки одного действия. Если у руки вышло больше 100%, остальные действия
 * уступают место, начиная с последнего.
 */
export function replaceAction(chart: Chart, index: number, next: Range): Chart {
  const ranges = actionRanges(chart)
  ranges[index] = next.slice()
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    let excess = ranges.reduce((sum, range) => sum + range[combo], 0) - 1
    for (let i = ranges.length - 1; i >= 0 && excess > 1e-9; i--) {
      if (i === index) continue
      const cut = Math.min(ranges[i][combo], excess)
      ranges[i][combo] = tidy(ranges[i][combo] - cut)
      excess -= cut
    }
  }
  return { ...chart, actions: ranges.map(formatRange) }
}

/** Доли действий для комбинации; последняя — пас. В сумме 1. */
export function splitOf(ranges: readonly Range[], combo: number): number[] {
  const shares = ranges.map((range) => range[combo])
  return [...shares, Math.max(0, tidy(1 - shares.reduce((sum, share) => sum + share, 0)))]
}

export interface Gap {
  hand: string
  /** Рука слабее, которую при этом играют чаще. */
  weaker: string
}

/**
 * Руки, которые играют реже, чем более слабая соседка: 99 выброшены, а 88 в игре.
 * Обычно это пропуск, а не замысел. Исключение — A6 рядом с A5: у пятёрки есть стрит-дро.
 */
export function findGaps(ranges: readonly Range[]): Gap[] {
  const played = Array.from({ length: CELL_COUNT }, (_, cell) => {
    const combos = CELL_COMBOS[cell]
    return combos.reduce((sum, combo) => sum + 1 - splitOf(ranges, combo).at(-1)!, 0) / combos.length
  })
  const gaps: Gap[] = []
  const compare = (strong: number, weak: number): void => {
    if (played[strong] < played[weak] - 1e-6) gaps.push({ hand: CELL_NAMES[strong], weaker: CELL_NAMES[weak] })
  }
  const ace = GRID - 1
  for (let rank = ace; rank > 0; rank--) compare(cellOf(rank, rank, false), cellOf(rank - 1, rank - 1, false))
  for (const suited of [true, false]) {
    for (let high = ace; high > 1; high--) {
      for (let low = high - 1; low > 0; low--) {
        if (high === ace && low === 4) continue
        compare(cellOf(high, low, suited), cellOf(high, low - 1, suited))
      }
    }
  }
  return gaps
}

/** Проверяет прочитанное из файла; null — запись не подходит. */
export function readChart(item: unknown): Chart | null {
  if (typeof item !== 'object' || item === null) return null
  const { id, name, spot, actions } = item as Record<string, unknown>
  const known = SPOTS.find((s) => s.id === spot)
  if (typeof id !== 'string' || id === '' || typeof name !== 'string' || !known) return null
  if (!Array.isArray(actions) || actions.length !== known.actions.length) return null
  if (!actions.every((text) => typeof text === 'string')) return null
  return { id, name, spot: known.id, actions: [...actions] }
}
