import { COMBO_COUNT, COMBO_HI, COMBO_LO, type Card } from './cards.ts'
import { BIT, CATEGORIES, classify, describeBoard, type BoardInfo, type CategoryId } from './classify.ts'
import { FIRST_CUSTOM_BIT, type CompiledCategory } from './custom.ts'
import { totalWeight, type Range } from './range.ts'

export const POSTFLOP = ['flop', 'turn', 'river'] as const
export type PostflopStreet = (typeof POSTFLOP)[number]

/** Группы действий по старшинству: рука, подходящая под несколько, сначала идёт в первую. */
export const GROUPS = ['Бет / рейз', 'Колл', 'Чек'] as const
export const RAISE = 0
export const CALL = 1
export const CHECK = 2

/** Доли категории по группам, каждая от 0 до 1, в сумме не больше 1. Остаток — ни в одной группе. */
export type Split = readonly number[]

export interface StreetFilter {
  /** Ключ — id встроенной или своей категории. */
  splits: Readonly<Record<string, Split>>
  /** Какие группы переходят на следующую улицу. */
  advancing: readonly boolean[]
}
export type Filters = Record<PostflopStreet, StreetFilter>

export const NO_FILTER: StreetFilter = { splits: {}, advancing: GROUPS.map(() => true) }
export const NO_FILTERS: Filters = { flop: NO_FILTER, turn: NO_FILTER, river: NO_FILTER }

export const isActive = (filter: StreetFilter): boolean => Object.keys(filter.splits).length > 0
export const frequencyOf = (filter: StreetFilter, id: string, group: number): number =>
  filter.splits[id]?.[group] ?? 0

const tidy = (value: number): number => Math.round(value * 1e4) / 1e4

/** Ставит частоту группы для категории; если сумма превысила 100%, урезает остальные, начиная с последней. */
export function setFrequency(
  filter: StreetFilter,
  id: string,
  group: number,
  frequency: number
): StreetFilter {
  const split = GROUPS.map((_, g) => (g === group ? frequency : frequencyOf(filter, id, g)))
  let excess = split.reduce((sum, f) => sum + f, 0) - 1
  for (let g = split.length - 1; g >= 0 && excess > 0; g--) {
    if (g === group) continue
    const cut = Math.min(split[g], excess)
    split[g] = tidy(split[g] - cut)
    excess -= cut
  }
  const { [id]: _previous, ...rest } = filter.splits
  return { ...filter, splits: split.some((f) => f > 0) ? { ...rest, [id]: split } : rest }
}

/** Убирает категорию из всех улиц, например когда её удалили. */
export function withoutCategory(filters: Filters, id: string): Filters {
  const clean = (filter: StreetFilter): StreetFilter => {
    const { [id]: _removed, ...splits } = filter.splits
    return { ...filter, splits }
  }
  return { flop: clean(filters.flop), turn: clean(filters.turn), river: clean(filters.river) }
}

export interface StreetResult {
  street: PostflopStreet
  board: BoardInfo
  /** Диапазон, с которым пришли на улицу (без комбинаций, занятых доской). */
  incoming: Range
  /** Заданы ли на улице группы. Если нет, дальше проходит весь диапазон. */
  filtered: boolean
  /** Часть диапазона в каждой группе. */
  groups: Range[]
  groupTotals: number[]
  /** Какие группы переходят на следующую улицу и что в них. */
  advancing: readonly boolean[]
  passing: Range
  passingTotal: number
  /** Маска категорий каждой комбинации; для занятых доской — 0. */
  masks: Uint32Array
  /** Комбинаций в каждой категории: сначала CATEGORIES, за ними свои. */
  counts: number[]
  /** То же с разбивкой по группам: [категория][группа]. */
  countsByGroup: number[][]
  total: number
}

/**
 * Проводит диапазон по улицам: на каждой убирает занятые доской комбинации,
 * считает категории, раскладывает руки по группам и пропускает дальше выбранные группы.
 */
export function analyze(
  range: Range,
  board: readonly Card[],
  filters: Filters,
  customs: readonly CompiledCategory[] = []
): StreetResult[] {
  const results: StreetResult[] = []
  let current = range

  for (let i = 0; i < POSTFLOP.length && board.length >= i + 3; i++) {
    const street = POSTFLOP[i]
    const cards = board.slice(0, i + 3)
    const info = describeBoard(cards)
    const onBoard = new Uint8Array(52)
    for (const card of cards) onBoard[card] = 1

    const filter = filters[street]
    const rules = Object.entries(filter.splits).flatMap(([id, split]) => {
      const own = customs.findIndex((custom) => custom.id === id)
      if (own >= 0) return [{ bit: 1 << (FIRST_CUSTOM_BIT + own), split, refines: customs[own].refines }]
      return id in BIT ? [{ bit: 1 << BIT[id as CategoryId], split, refines: 0 }] : []
    })
    const filtered = rules.length > 0
    const incoming = new Float64Array(COMBO_COUNT)
    const passing = new Float64Array(COMBO_COUNT)
    const groups = GROUPS.map(() => new Float64Array(COMBO_COUNT))
    const masks = new Uint32Array(COMBO_COUNT)
    const counts = new Array<number>(CATEGORIES.length + customs.length).fill(0)
    const countsByGroup = counts.map(() => GROUPS.map(() => 0))

    for (let combo = 0; combo < COMBO_COUNT; combo++) {
      const a = COMBO_HI[combo]
      const b = COMBO_LO[combo]
      if (onBoard[a] || onBoard[b]) continue
      const weight = current[combo]
      if (weight === 0) continue
      let mask = classify(a, b, info)
      const builtIn = mask
      customs.forEach((custom, i) => {
        if (custom.matches(a, b, builtIn, info)) mask |= 1 << (FIRST_CUSTOM_BIT + i)
      })
      masks[combo] = mask
      incoming[combo] = weight
      for (let bit = 0; bit < counts.length; bit++) if (mask & (1 << bit)) counts[bit] += weight

      if (!filtered) {
        passing[combo] = weight
        continue
      }
      // Своя категория с заданными частотами отменяет для своих рук правила тех, что она уточняет.
      let rulesMask = mask
      for (const rule of rules) if (mask & rule.bit) rulesMask &= ~rule.refines
      // Группа берёт наибольшую из частот подходящих категорий, но не больше, чем оставили старшие группы.
      let left = 1
      for (let g = 0; g < groups.length && left > 0; g++) {
        let wanted = 0
        for (const rule of rules) if (rulesMask & rule.bit) wanted = Math.max(wanted, rule.split[g])
        const taken = Math.min(wanted, left)
        if (taken === 0) continue
        left = tidy(left - taken)
        const part = weight * taken
        groups[g][combo] = part
        if (filter.advancing[g]) passing[combo] += part
        for (let bit = 0; bit < counts.length; bit++) if (mask & (1 << bit)) countsByGroup[bit][g] += part
      }
    }

    results.push({
      street,
      board: info,
      incoming,
      filtered,
      groups,
      groupTotals: groups.map(totalWeight),
      advancing: filter.advancing,
      passing,
      passingTotal: totalWeight(passing),
      masks,
      counts,
      countsByGroup,
      total: totalWeight(incoming)
    })
    current = passing
  }
  return results
}
