import { describe, expect, it } from 'vitest'
import { NO_FILTERS, analyze } from '../src/core/analysis.ts'
import { comboIndex, parseCards } from '../src/core/cards.ts'
import { BIT, CATEGORIES, maskOf } from '../src/core/classify.ts'
import { parseRange } from '../src/core/notation.ts'

const range = (text: string): Float64Array => parseRange(text).range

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
    const filters = { ...NO_FILTERS, flop: maskOf('topPair', 'set') }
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
      const [flop] = analyze(range('Ah5h'), board, { ...NO_FILTERS, flop: maskOf(id) })
      expect(flop.passing[comboIndex(a, b)]).toBe(1)
    }
    const [flop] = analyze(range('Ah5h'), board, { ...NO_FILTERS, flop: maskOf('gutshot') })
    expect(flop.passingTotal).toBe(0)
  })

  it('учитывает дробные веса', () => {
    const [flop] = analyze(range('AKs:0.5, QQ'), parseCards('Ks 7d 2c'), NO_FILTERS)
    expect(flop.total).toBe(7.5)
    expect(flop.counts[BIT.topPair]).toBe(1.5)
  })
})
