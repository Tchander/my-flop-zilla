import { describe, expect, it } from 'vitest'
import {
  CALL,
  NO_FILTER,
  NO_FILTERS,
  analyze,
  setFrequency,
  type Filters,
  type StreetFilter
} from '../src/core/analysis.ts'
import { comboIndex, parseCards } from '../src/core/cards.ts'
import { BIT, CATEGORIES, type CategoryId } from '../src/core/classify.ts'
import { parseRange } from '../src/core/notation.ts'

const range = (text: string): Float64Array => parseRange(text).range
/** Фильтр флопа, где перечисленные категории целиком идут в колл. */
const callFlop = (...ids: CategoryId[]): Filters => ({
  ...NO_FILTERS,
  flop: ids.reduce((filter, id) => setFrequency(filter, id, CALL, 1), NO_FILTER)
})

describe('проход по улицам', () => {
  it('считает пример AK, 77, QJs на K♠ 7♦ 2♣', () => {
    const [flop] = analyze(range('AK, 77, QJs'), parseCards('Ks 7d 2c'), NO_FILTERS)
    expect(flop.total).toBe(19)
    expect(flop.counts[BIT.topPair]).toBe(12)
    expect(flop.counts[BIT.set]).toBe(3)
    expect(flop.counts[BIT.nothing]).toBe(4)
  })

  it('без полного флопа ничего не считает', () => {
    expect(analyze(range('AA'), parseCards('Ks 7d'), NO_FILTERS)).toEqual([])
  })

  it('готовые руки в сумме дают весь диапазон на каждой улице', () => {
    const streets = analyze(range('random'), parseCards('Ks 7d 2c 7h Ts'), NO_FILTERS)
    expect(streets.map((s) => s.total)).toEqual([1176, 1128, 1081])
    for (const street of streets) {
      const made = CATEGORIES.reduce((sum, c, i) => sum + (c.kind === 'made' ? street.counts[i] : 0), 0)
      expect(made).toBe(street.total)
    }
  })

  it('переносит на следующую улицу только прошедшие фильтр руки', () => {
    const filters = callFlop('topPair', 'set')
    const [flop, turn] = analyze(range('AK, 77, QJs'), parseCards('Ks 7d 2c Ad'), filters)
    expect(flop.total).toBe(19)
    expect(flop.passingTotal).toBe(15)
    // Бубновый туз снимает 3 из 12 комбинаций AK, остальные собрали две пары.
    expect(turn.total).toBe(12)
    expect(turn.counts[BIT.twoPair]).toBe(9)
    expect(turn.counts[BIT.set]).toBe(3)
    expect(turn.passingTotal).toBe(12)
  })

  it('руку с дро пропускает по любой из её категорий', () => {
    const [a, b] = parseCards('Ah 5h')
    const board = parseCards('Kh 7h 2c')
    for (const id of ['aceHigh', 'flushDraw'] as const) {
      const [flop] = analyze(range('Ah5h'), board, callFlop(id))
      expect(flop.passing[comboIndex(a, b)]).toBe(1)
    }
    const [flop] = analyze(range('Ah5h'), board, callFlop('gutshot'))
    expect(flop.passingTotal).toBe(0)
  })

  it('учитывает дробные веса', () => {
    const [flop] = analyze(range('AKs:0.5, QQ'), parseCards('Ks 7d 2c'), NO_FILTERS)
    expect(flop.total).toBe(7.5)
    expect(flop.counts[BIT.topPair]).toBe(1.5)
  })
})

describe('группы и частоты', () => {
  const RAISE = 0
  const CHECK = 2
  const build = (...rules: [CategoryId, number, number][]): StreetFilter =>
    rules.reduce((filter, [id, group, frequency]) => setFrequency(filter, id, group, frequency), NO_FILTER)
  const flopWith = (hands: string, board: string, filter: StreetFilter): ReturnType<typeof analyze>[number] =>
    analyze(range(hands), parseCards(board), { ...NO_FILTERS, flop: filter })[0]

  it('сумма частот категории не превышает 100%', () => {
    expect(build(['topPair', CALL, 1], ['topPair', RAISE, 0.3]).splits.topPair).toEqual([0.3, 0.7, 0])
    expect(build(['topPair', RAISE, 0.3], ['topPair', CALL, 1]).splits.topPair).toEqual([0, 1, 0])
    const three = build(['topPair', RAISE, 0.4], ['topPair', CALL, 0.3], ['topPair', CHECK, 0.3])
    expect(setFrequency(three, 'topPair', RAISE, 0.8).splits.topPair).toEqual([0.8, 0.2, 0])
    expect(setFrequency(build(['topPair', CALL, 1]), 'topPair', CALL, 0).splits).toEqual({})
  })

  it('делит категорию между группами', () => {
    const flop = flopWith('AK, 77, QJs', 'Ks 7d 2c', build(['topPair', CALL, 1], ['topPair', RAISE, 0.25], ['set', RAISE, 1]))
    expect(flop.groupTotals).toEqual([3 + 3, 9, 0])
    expect(flop.countsByGroup[BIT.topPair]).toEqual([3, 9, 0])
    expect(flop.countsByGroup[BIT.nothing]).toEqual([0, 0, 0])
    expect(flop.passingTotal).toBe(15)
  })

  it('рука из нескольких категорий идёт сначала в старшую группу, остаток — в младшую', () => {
    // A♥K♠ на K♥7♥2♥: топ-пара и флеш-дро.
    const flop = flopWith('AhKs', 'Kh 7h 2h', build(['topPair', CALL, 1], ['flushDraw', RAISE, 0.5]))
    expect(flop.groupTotals).toEqual([0.5, 0.5, 0])
    const both = flopWith('AhKs', 'Kh 7h 2h', build(['topPair', CALL, 0.6], ['flushDraw', CALL, 0.3]))
    expect(both.groupTotals).toEqual([0, 0.6, 0])
  })

  it('на следующую улицу переходят только выбранные группы', () => {
    const filter = build(['topPair', CALL, 1], ['set', RAISE, 1])
    const onlyCall = { ...filter, advancing: [false, true, true] }
    const [flop, turn] = analyze(range('AK, 77, QJs'), parseCards('Ks 7d 2c 3h'), { ...NO_FILTERS, flop: onlyCall })
    expect(flop.groupTotals).toEqual([3, 12, 0])
    expect(flop.passingTotal).toBe(12)
    expect(turn.total).toBe(12)
    expect(turn.counts[BIT.set]).toBe(0)
  })

  it('переносит дробные частоты как веса', () => {
    const [, turn] = analyze(range('AK, 77, QJs'), parseCards('Ks 7d 2c 3h'), {
      ...NO_FILTERS,
      flop: build(['topPair', CALL, 0.3])
    })
    expect(turn.total).toBeCloseTo(3.6, 10)
  })

  it('группы и остаток вместе дают весь диапазон для любых правил', () => {
    let seed = 11
    const random = (): number => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647
    for (let n = 0; n < 40; n++) {
      let filter = NO_FILTER
      for (const { id } of CATEGORIES) {
        for (const g of [RAISE, CALL, CHECK]) if (random() < 0.4) filter = setFrequency(filter, id, g, Math.ceil(random() * 100) / 100)
      }
      const flop = flopWith('random', '9h 8h 3c', filter)
      const grouped = flop.groups.reduce((sum, g) => sum.map((w, i) => w + g[i]), new Float64Array(1326))
      expect(grouped.every((w, i) => w >= 0 && w <= flop.incoming[i] + 1e-9)).toBe(true)
      expect(flop.passingTotal).toBeCloseTo(flop.filtered ? flop.groupTotals.reduce((a, b) => a + b, 0) : flop.total, 6)
    }
  })
})
