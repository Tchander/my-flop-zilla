import { describe, expect, it } from 'vitest'
import { parseRange } from '../src/core/notation.ts'
import { CELL_NAMES, COMBO_CELL } from '../src/core/range.ts'
import {
  LEARNED,
  cellWeights,
  handOf,
  isWeak,
  judge,
  pickCombo,
  readRecord,
  updateRecord,
  type HandRecord
} from '../src/core/trainer.ts'

const ranges = [parseRange('QQ+, AKs').range, parseRange('JJ-77, AQs').range]
const weight = (hand: string, records: HandRecord[] = []): number =>
  cellWeights(ranges, records)[CELL_NAMES.indexOf(hand)]

function seeded(seed: number): () => number {
  return () => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647
}

describe('оценка ответа', () => {
  it('учитывает смешанные руки', () => {
    expect(judge([1, 0, 0], 0)).toBe('right')
    expect(judge([1, 0, 0], 2)).toBe('wrong')
    expect(judge([0.5, 0.5, 0], 1)).toBe('right')
    expect(judge([0.25, 0.75, 0], 0)).toBe('mixed')
  })
})

describe('выбор рук', () => {
  it('граница чарта важнее середины, а очевидный мусор редок', () => {
    expect(weight('77')).toBeGreaterThan(weight('72o'))
    expect(weight('66')).toBeGreaterThan(weight('72o'))
    expect(weight('72o')).toBeGreaterThan(0)
  })

  it('ошибка поднимает руку, верные ответы возвращают её назад', () => {
    let records = updateRecord([], 'c1', '99', false)
    const afterError = weight('99', records)
    expect(afterError).toBeGreaterThan(weight('99') * 3)
    expect(isWeak(records[0])).toBe(true)
    let previous = afterError
    for (let i = 0; i < LEARNED; i++) {
      records = updateRecord(records, 'c1', '99', true)
      expect(weight('99', records)).toBeLessThan(previous)
      previous = weight('99', records)
    }
    expect(isWeak(records[0])).toBe(false)
    expect(records).toEqual([{ chart: 'c1', hand: '99', right: LEARNED, wrong: 1, streak: LEARNED }])
  })

  it('спрашивает по весам и не повторяет недавние', () => {
    const random = seeded(5)
    const weights = cellWeights(ranges, updateRecord([], 'c1', '99', false))
    const nines = CELL_NAMES.indexOf('99')
    let asked = 0
    for (let n = 0; n < 4000; n++) if (COMBO_CELL[pickCombo(weights, [], null, random)] === nines) asked++
    const expected = weights[nines] / weights.reduce((a, b) => a + b, 0)
    expect(asked / 4000).toBeGreaterThan(expected * 0.7)
    expect(asked / 4000).toBeLessThan(expected * 1.3)
    for (let n = 0; n < 500; n++) expect(handOf(pickCombo(weights, [nines], null, random))).not.toBe('99')
  })

  it('выдаёт корректную руку и на краях случайного числа', () => {
    const weights = cellWeights(ranges, [])
    for (const value of [0, 0.5, 0.9999999999999999]) {
      const combo = pickCombo(weights, [], null, () => value)
      expect(combo).toBeGreaterThanOrEqual(0)
      expect(combo).toBeLessThan(1326)
    }
  })
})

describe('ответ на 3-бет', () => {
  const opening = parseRange('77+, AKs:0.5, AhQh').range

  it('спрашивает только открытые руки, вплоть до мастей', () => {
    const random = seeded(3)
    const weights = cellWeights(ranges, [], opening)
    const seen = new Set<string>()
    for (let n = 0; n < 3000; n++) {
      const combo = pickCombo(weights, [], opening, random)
      expect(opening[combo]).toBeGreaterThan(0)
      seen.add(handOf(combo))
    }
    expect([...seen].sort()).toEqual(['77', '88', '99', 'AA', 'AKs', 'AQs', 'JJ', 'KK', 'QQ', 'TT'])
  })

  it('не зависает, когда остались только недавние руки', () => {
    const only = parseRange('AA').range
    const weights = cellWeights(ranges, [], only)
    expect(handOf(pickCombo(weights, [CELL_NAMES.indexOf('AA')], only, seeded(1)))).toBe('AA')
  })
})

describe('записи', () => {
  it('чарты не смешиваются', () => {
    const records = updateRecord(updateRecord([], 'c1', 'AA', true), 'c2', 'AA', false)
    expect(records.map(({ chart, right, wrong }) => [chart, right, wrong])).toEqual([
      ['c1', 1, 0],
      ['c2', 0, 1]
    ])
  })
  it('испорченные отвергаются', () => {
    const good = { chart: 'c1', hand: 'AKs', right: 1, wrong: 0, streak: 1 }
    expect(readRecord(good)).toEqual(good)
    for (const bad of [null, { ...good, hand: 'XX' }, { ...good, wrong: -1 }, { ...good, streak: '1' }]) {
      expect(readRecord(bad)).toBeNull()
    }
  })
})
