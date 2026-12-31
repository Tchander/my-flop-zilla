import { describe, expect, it } from 'vitest'
import { COMBO_HI, COMBO_LO, type Card } from '../src/core/cards.ts'
import type { EquityInput } from '../src/core/equity.ts'
import { evaluate } from '../src/core/evaluator.ts'
import { equity, input } from './equityInput.ts'

/** Прямой перебор: каждая пара рук на каждом доезде, без каких-либо ускорений. */
function bruteForce({ hero, villain, board, dead }: EquityInput): { win: number; tie: number } {
  let win = 0
  let tie = 0
  let total = 0
  const runouts = (used: Set<Card>, count: number, from = 0): Card[][] => {
    if (count === 0) return [[]]
    const result: Card[][] = []
    for (let card = from; card < 52; card++) {
      if (!used.has(card)) for (const rest of runouts(used, count - 1, card + 1)) result.push([card, ...rest])
    }
    return result
  }
  const combos = (range: Float64Array): number[] => [...range.keys()].filter((i) => range[i] > 0)
  for (const h of combos(hero)) {
    for (const v of combos(villain)) {
      const known = [COMBO_HI[h], COMBO_LO[h], COMBO_HI[v], COMBO_LO[v], ...board, ...dead]
      const used = new Set(known)
      if (used.size < known.length) continue
      for (const runout of runouts(used, 5 - board.length)) {
        const full = [...board, ...runout]
        const a = evaluate([COMBO_HI[h], COMBO_LO[h], ...full])
        const b = evaluate([COMBO_HI[v], COMBO_LO[v], ...full])
        const weight = hero[h] * villain[v]
        total += weight
        if (a > b) win += weight
        else if (a === b) tie += weight
      }
    }
  }
  return { win: win / total, tie: tie / total }
}

describe('эквити совпадает с прямым перебором', () => {
  const cases: [string, ...Parameters<typeof input>][] = [
    ['рука против диапазона на флопе', 'AhQh', 'KQs, 99, 87s', 'Kh 7h 2c'],
    ['диапазон против диапазона на флопе', 'AKs, 77', 'QQ, JTs:0.5, KQs', 'Ks 7d 2c'],
    ['с мёртвыми картами', 'AhQh', 'KQs, 77', 'Kh 7h 2c', '3h 4h Kd'],
    ['широкие диапазоны с весами на тёрне', '99+, AJs+, KQo:0.3, 76s', 'TT-66, ATs+:0.75, KTs+, QJo', 'Ks 7d 2c 9h'],
    ['общие руки у обеих сторон', 'QQ+, AK', 'QQ+, AK', 'Qs 7d 2c 9h'],
    ['ривер с дележами', 'A2s+, KTo+', 'A9o+, 55-22, T9s', 'Ks Kd 9c 9h 4s'],
    ['доска играет за всех', '22+', 'A2s+', 'As Ks Qs Js Ts']
  ]
  it.each(cases)('%s', (_name, ...args) => {
    const expected = bruteForce(input(...args))
    const actual = equity(...args)
    expect(actual.exact).toBe(true)
    expect(actual.done).toBe(true)
    expect(actual.win).toBeCloseTo(expected.win, 10)
    expect(actual.tie).toBeCloseTo(expected.tie, 10)
    expect(actual.equity).toBeCloseTo(expected.win + expected.tie / 2, 10)
  })
})
