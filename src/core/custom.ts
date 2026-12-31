import { ACE, COMBO_COUNT, COMBO_HI, COMBO_LO, comboIndex, rankOf, suitOf, type Card } from './cards.ts'
import { BIT, CATEGORIES, maskOf, type BoardInfo, type CategoryId } from './classify.ts'
import { popcount } from './evaluator.ts'
import { parseRange } from './notation.ts'

export const DRAWS = [
  { id: 'flushDraw', label: 'Флеш-дро' },
  { id: 'openEnded', label: 'Стрит-дро, 8 аутов' },
  { id: 'gutshot', label: 'Гатшот' },
  { id: 'overcards', label: 'Две оверкарты' },
  { id: 'backdoorFlush', label: 'Бэкдор флеш-дро' }
] as const
export type DrawId = (typeof DRAWS)[number]['id']

/** Своя категория: рука подходит, если выполнены все заданные условия. */
export interface CustomCategory {
  id: string
  name: string
  /** Любая из этих готовых рук; пусто — любая готовая рука. */
  made: CategoryId[]
  /** true — дро должно быть, false — его быть не должно; не указано — неважно. */
  draws: Partial<Record<DrawId, boolean>>
  /** Границы кикера, ранги 0–12. Проверяются у пары с доской, трипса и туз-хая. */
  kicker: { from: number; to: number } | null
  /** 1 — моя карта даёт натсовый флеш, 2 — второй по силе и т. д. Только для флеша и флеш-дро. */
  flushTop: number | null
  /** Только эти руки, запись диапазона; пусто — любые. */
  hands: string
}

/** Биты 20–31 общей маски категорий остаются для своих. */
export const FIRST_CUSTOM_BIT = CATEGORIES.length
export const MAX_CUSTOM = 32 - FIRST_CUSTOM_BIT

export interface CompiledCategory {
  id: string
  matches: (a: Card, b: Card, mask: number, board: BoardInfo) => boolean
  /** Встроенные категории, которые эта уточняет: их правила к её рукам не применяются. */
  refines: number
}

const ALL_BUILT_IN = 2 ** FIRST_CUSTOM_BIT - 1
const PAIR_WITH_BOARD = maskOf('topPair', 'secondPair', 'weakPair', 'trips')
const WITH_KICKER = PAIR_WITH_BOARD | maskOf('aceHigh')

/** Карта, которая остаётся рядом с парой, трипсом или тузом; null — кикера нет (карманная пара). */
function kickerRank(r1: number, r2: number, mask: number, board: BoardInfo): number | null {
  if (r1 === r2) return null
  if (mask & PAIR_WITH_BOARD) {
    const [high, low] = r1 > r2 ? [r1, r2] : [r2, r1]
    return board.countByRank[high] > 0 ? low : high
  }
  return r1 === ACE ? r2 : r1
}

/** Каким по силе будет мой флеш: 1 — натсовый. null — нет ни флеша, ни флеш-дро. */
function flushPlace(a: Card, b: Card, board: BoardInfo): number | null {
  for (const suit of [suitOf(a), suitOf(b)]) {
    const own = [a, b].filter((card) => suitOf(card) === suit).map(rankOf)
    if (own.length + board.suitCounts[suit] < 4) continue
    const best = Math.max(...own)
    const higherOnBoard = popcount(board.suitMasks[suit] >> (best + 1))
    return ACE - best - higherOnBoard + 1
  }
  return null
}

/** Три карты одной масти на флопе, хотя бы одна из них моя. */
function hasBackdoorFlush(a: Card, b: Card, board: BoardInfo): boolean {
  if (board.cards !== 3) return false
  return [suitOf(a), suitOf(b)].some(
    (suit) => board.suitCounts[suit] + (suitOf(a) === suit ? 1 : 0) + (suitOf(b) === suit ? 1 : 0) === 3
  )
}

export function compileCategory({ id, made, draws, kicker, flushTop, hands }: CustomCategory): CompiledCategory {
  const madeMask = maskOf(...made)
  let needed = 0
  let banned = 0
  for (const draw of ['flushDraw', 'openEnded', 'gutshot', 'overcards'] as const) {
    if (draws[draw] === true) needed |= 1 << BIT[draw]
    if (draws[draw] === false) banned |= 1 << BIT[draw]
  }
  const backdoor = draws.backdoorFlush
  const allowed = hands.trim() === '' ? null : parseRange(hands).range

  let refines = madeMask | needed
  if (kicker && made.length === 0) refines |= WITH_KICKER
  if (flushTop !== null && made.length === 0) refines |= maskOf('flush', 'flushDraw')
  // Заданы только конкретные руки — точнее уже некуда, встроенные правила к ним не нужны.
  if (refines === 0 && allowed) refines = ALL_BUILT_IN

  return {
    id,
    refines,
    matches: (a, b, mask, board) => {
      if (allowed && allowed[comboIndex(a, b)] === 0) return false
      if (madeMask && !(mask & madeMask)) return false
      if ((mask & needed) !== needed || mask & banned) return false
      if (backdoor !== undefined && hasBackdoorFlush(a, b, board) !== backdoor) return false
      if (kicker) {
        if (mask & WITH_KICKER) {
          const rank = kickerRank(rankOf(a), rankOf(b), mask, board)
          if (rank === null || rank < kicker.from || rank > kicker.to) return false
        } else if (made.length === 0) return false
      }
      if (flushTop !== null) {
        const place = flushPlace(a, b, board)
        if (place === null || place > flushTop) return false
      }
      return true
    }
  }
}

/** Что не так с категорией; null — можно сохранять. */
export function problemWith(category: CustomCategory): string | null {
  if (category.name.trim() === '') return 'Введи название.'
  const { made, draws, kicker, flushTop, hands } = category
  if (kicker && kicker.from > kicker.to) return 'Кикер «от» старше, чем «до».'
  const { range, errors } = parseRange(hands)
  if (errors.length > 0) return `Не понимаю руки: ${errors.join(', ')}.`
  if (hands.trim() !== '' && !range.some((weight) => weight > 0)) return 'В списке рук ничего нет.'
  const empty = made.length === 0 && Object.values(draws).every((v) => v === undefined) && !kicker && flushTop === null
  return empty && hands.trim() === '' ? 'Задай хотя бы одно условие.' : null
}

const isRank = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= ACE

/** Проверяет прочитанное из файла и оставляет только известные поля; null — запись не подходит. */
export function readCategory(item: unknown): CustomCategory | null {
  if (typeof item !== 'object' || item === null) return null
  const { id, name, made, draws, kicker, flushTop, hands } = item as Record<string, unknown>
  if (typeof id !== 'string' || id === '' || id in BIT || typeof name !== 'string' || typeof hands !== 'string') return null
  const isMade = (x: unknown): x is CategoryId => CATEGORIES.some((c) => c.id === x && c.kind === 'made')
  if (!Array.isArray(made) || !made.every(isMade)) return null
  if (typeof draws !== 'object' || draws === null) return null
  const entries = Object.entries(draws)
  if (!entries.every(([key, value]) => DRAWS.some((d) => d.id === key) && typeof value === 'boolean')) return null
  let limits: CustomCategory['kicker'] = null
  if (kicker !== null) {
    if (typeof kicker !== 'object' || kicker === undefined) return null
    const { from, to } = kicker as Record<string, unknown>
    if (!isRank(from) || !isRank(to)) return null
    limits = { from, to }
  }
  if (flushTop !== null && !(Number.isInteger(flushTop) && Number(flushTop) >= 1)) return null
  return {
    id,
    name,
    made: [...made],
    draws: Object.fromEntries(entries) as CustomCategory['draws'],
    kicker: limits,
    flushTop: flushTop as number | null,
    hands
  }
}

/** Сколько комбинаций диапазона подходит под категорию на этой улице. */
export function countMatches(
  category: CompiledCategory,
  { incoming, masks, board }: { incoming: Float64Array; masks: Uint32Array; board: BoardInfo }
): number {
  let sum = 0
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    if (incoming[combo] === 0) continue
    if (category.matches(COMBO_HI[combo], COMBO_LO[combo], masks[combo], board)) sum += incoming[combo]
  }
  return sum
}
