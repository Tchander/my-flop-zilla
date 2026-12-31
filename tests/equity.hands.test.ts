import { describe, expect, it } from 'vitest'
import { COMBO_HI, COMBO_LO, parseCards } from '../src/core/cards.ts'
import { computeEquity, curveSteps, finish, nextCardSteps } from '../src/core/equity.ts'
import { singleHand } from '../src/core/range.ts'
import { input } from './equityInput.ts'

describe('график эквити', () => {
  it.each([
    ['флоп, широкие диапазоны', '99+, AJs+, KQo:0.3, 76s', 'TT-66, ATs+:0.75, KTs+', 'Ks 7d 2c', '9s'],
    ['тёрн, одна рука против диапазона', 'AhQh', 'KQs, 99, 87s', 'Kh 7h 2c 3d', '']
  ])('каждая точка равна эквити этой руки отдельно: %s', (_name, ...args) => {
    const spot = input(...args)
    const curve = finish(curveSteps(spot))!
    expect(curve.exact).toBe(true)
    for (const [hands, against] of [
      [curve.hero, spot.villain],
      [curve.villain, spot.hero]
    ] as const) {
      expect(hands.length).toBeGreaterThan(0)
      for (const { combo, equity } of hands) {
        const alone = singleHand(COMBO_HI[combo], COMBO_LO[combo])
        expect(equity).toBeCloseTo(computeEquity({ ...spot, hero: alone, villain: against })!.equity, 10)
      }
      expect(hands.every((hand, i) => i === 0 || hand.equity <= hands[i - 1].equity)).toBe(true)
    }
    expect(curve.hero.every(({ combo, weight }) => weight === spot.hero[combo])).toBe(true)
  })

  it('без совместимых рук графика нет', () => {
    expect(finish(curveSteps(input('AsAh', 'AsKs', 'Kh 7h 2c')))).toBeNull()
  })
})

describe('следующая карта', () => {
  it.each(['Ks 7d 2c', 'Ks 7d 2c 9h'])('среднее по картам равно текущему эквити: %s', (board) => {
    const spot = input('AQs, 77, JTs:0.5', 'KQ, 99, 87s', board, '3h')
    const next = finish(nextCardSteps(spot))!
    expect(next.cards.length).toBe(52 - parseCards(board).length - 1)
    expect(next.equity).toBeCloseTo(computeEquity(spot)!.equity, 10)
    const { card, equity } = next.cards[10]
    expect(equity).toBeCloseTo(computeEquity({ ...spot, board: [...spot.board, card] })!.equity, 10)
  })

  it('не предлагает карты из моей руки', () => {
    const next = finish(nextCardSteps(input('AhQh', 'KQs, 99', 'Kh 7h 2c')))!
    expect(next.cards.length).toBe(47)
    const [ah, threeH, nineH] = parseCards('Ah 3h 9h')
    const at = (card: number): number | undefined => next.cards.find((c) => c.card === card)?.equity
    expect(at(ah)).toBeUndefined()
    // Натсовый флеш, который уже нельзя обогнать.
    expect(at(threeH)).toBe(1)
    // KQs (3 комбинации) мертвы, а у 99 (тоже 3) теперь сет и 10 аутов из 44 на фулл-хаус или каре.
    expect(at(nineH)).toBeCloseTo((1 + 34 / 44) / 2, 10)
  })

  it('на префлопе и ривере не считается', () => {
    expect(finish(nextCardSteps(input('AA', 'KK')))).toBeNull()
    expect(finish(nextCardSteps(input('AA', 'QQ', 'Ks 7d 2c 9h 3s')))).toBeNull()
  })
})
