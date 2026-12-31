import { describe, expect, it } from 'vitest'
import { COMBO_COUNT, comboIndex, parseCards } from '../src/core/cards.ts'
import { formatRange, parseRange } from '../src/core/notation.ts'
import { CELL_COMBOS, CELL_NAMES, topRange, totalWeight, weightByCell } from '../src/core/range.ts'
import { HAND_RANKING } from '../src/core/ranking.ts'

const hands = (text: string): string[] => {
  const { range, errors } = parseRange(text)
  expect(errors).toEqual([])
  return CELL_NAMES.filter((_, cell) => weightByCell(range)[cell] > 0).sort()
}
const size = (text: string): number => totalWeight(parseRange(text).range)

describe('матрица', () => {
  it('содержит 169 клеток и все 1326 комбинаций', () => {
    expect(new Set(CELL_NAMES).size).toBe(169)
    expect(CELL_COMBOS.flat().length).toBe(COMBO_COUNT)
    expect(CELL_NAMES[0]).toBe('AA')
    expect(CELL_NAMES[1]).toBe('AKs')
    expect(CELL_NAMES[13]).toBe('AKo')
    for (let cell = 0; cell < 169; cell++) {
      const expected = CELL_NAMES[cell].length === 2 ? 6 : CELL_NAMES[cell].endsWith('s') ? 4 : 12
      expect(CELL_COMBOS[cell].length).toBe(expected)
    }
  })
})

describe('запись диапазона', () => {
  it('понимает отдельные руки', () => {
    expect(size('AA')).toBe(6)
    expect(size('AKs')).toBe(4)
    expect(size('AKo')).toBe(12)
    expect(size('AK')).toBe(16)
    expect(size('KA')).toBe(16)
    expect(size('random')).toBe(1326)
  })

  it('понимает плюс и диапазоны через дефис', () => {
    expect(hands('QQ+')).toEqual(['AA', 'KK', 'QQ'])
    expect(hands('KTs+')).toEqual(['KJs', 'KQs', 'KTs'])
    expect(hands('A5s-A2s')).toEqual(['A2s', 'A3s', 'A4s', 'A5s'])
    expect(hands('A2s - A5s')).toEqual(['A2s', 'A3s', 'A4s', 'A5s'])
    expect(hands('TT-77')).toEqual(['77', '88', '99', 'TT'])
    expect(hands('T9s-65s')).toEqual(['65s', '76s', '87s', '98s', 'T9s'])
  })

  it('понимает конкретные масти, веса и русские буквы', () => {
    const { range } = parseRange('AhKh')
    expect(totalWeight(range)).toBe(1)
    const [a, k] = parseCards('Ah Kh')
    expect(range[comboIndex(a, k)]).toBe(1)
    expect(size('AKs:0.5')).toBe(2)
    expect(size('АКs')).toBe(4)
  })

  it('сообщает о непонятных фрагментах и сохраняет остальное', () => {
    const { range, errors } = parseRange('AA, XYs, AAs, AKs-QJo, KJs:2, QQ:, AhAh')
    expect(errors).toEqual(['XYs', 'AAs', 'AKs-QJo', 'KJs:2', 'QQ:', 'AhAh'])
    expect(totalWeight(range)).toBe(6)
  })

  it('сворачивает диапазон в короткую запись', () => {
    expect(formatRange(parseRange('AA KK QQ AKs AQs A5s A4s A3s KQo').range)).toBe(
      'QQ+, AQs+, A5s-A3s, KQo'
    )
    expect(formatRange(parseRange('99-66, AhKh').range)).toBe('99-66, AhKh')
    expect(formatRange(parseRange('').range)).toBe('')
    expect(formatRange(parseRange('random').range)).toBe('random')
  })

  it('переживает запись и чтение без потерь', () => {
    let seed = 7
    const random = (): number => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647
    for (let n = 0; n < 200; n++) {
      const { range } = parseRange('')
      for (const combos of CELL_COMBOS) {
        const mode = random()
        const weight = [1, 0.5, 0.25][Math.floor(random() * 3)]
        for (const combo of combos) {
          if (mode < 0.4) range[combo] = weight
          else if (mode < 0.5 && random() < 0.5) range[combo] = weight
        }
      }
      const back = parseRange(formatRange(range))
      expect(back.errors).toEqual([])
      expect(Array.from(back.range)).toEqual(Array.from(range))
    }
  })
})

describe('ползунок', () => {
  it('использует каждую руку рейтинга ровно один раз', () => {
    expect([...HAND_RANKING].sort()).toEqual([...CELL_NAMES].sort())
  })

  it('набирает нужную долю и только расширяется', () => {
    expect(totalWeight(topRange(0))).toBe(0)
    expect(totalWeight(topRange(100))).toBe(1326)
    let previous = topRange(0)
    for (let percent = 1; percent <= 100; percent++) {
      const range = topRange(percent)
      expect(Math.abs((totalWeight(range) / 1326) * 100 - percent)).toBeLessThan(0.5)
      expect(previous.every((weight, i) => weight <= range[i])).toBe(true)
      previous = range
    }
  })
})
