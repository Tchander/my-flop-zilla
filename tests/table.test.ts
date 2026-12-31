import { describe, expect, it } from 'vitest'
import { parseCards } from '../src/core/cards.ts'
import { parseRange } from '../src/core/notation.ts'
import { singleHand, totalWeight, withoutCards } from '../src/core/range.ts'
import {
  EMPTY_TABLE,
  MAX_DEAD,
  dealtBoard,
  handCards,
  placeCard,
  randomFlop,
  randomNextCard,
  removeCard,
  usedCards,
  type Table
} from '../src/core/table.ts'

const [As, Kd, Qh, Js, Tc] = parseCards('As Kd Qh Js Tc')

describe('карты на столе', () => {
  it('кладёт карты по порядку и возвращает доску до первого пропуска', () => {
    let table: Table = EMPTY_TABLE
    for (const card of [As, Kd, Qh, Js]) table = placeCard(table, card, 'board')
    expect(dealtBoard(table)).toEqual([As, Kd, Qh, Js])
    table = removeCard(table, Kd)
    expect(dealtBoard(table)).toEqual([As])
    expect(dealtBoard(placeCard(table, Tc, 'board'))).toEqual([As, Tc, Qh, Js])
  })

  it('карта не может лежать в двух местах', () => {
    const inHand = placeCard(EMPTY_TABLE, As, 'hand')
    const moved = placeCard(inHand, As, 'dead')
    expect(handCards(moved)).toEqual([])
    expect(usedCards(moved)).toEqual([As])
  })

  it('не кладёт карту, если места нет, и не теряет её', () => {
    let table = placeCard(placeCard(EMPTY_TABLE, As, 'hand'), Kd, 'hand')
    table = placeCard(table, Qh, 'dead')
    expect(placeCard(table, Qh, 'hand')).toBe(table)
    let full: Table = EMPTY_TABLE
    for (let card = 0; card < MAX_DEAD + 5; card++) full = placeCard(full, card, 'dead')
    expect(full.dead.length).toBe(MAX_DEAD)
  })

  it('случайные карты не повторяют руку, мёртвые и доску', () => {
    let table: Table = placeCard(placeCard(EMPTY_TABLE, As, 'hand'), Kd, 'dead')
    for (let n = 0; n < 500; n++) {
      table = randomNextCard(randomNextCard(randomFlop(table)))
      const used = usedCards(table)
      expect(used.length).toBe(7)
      expect(new Set(used).size).toBe(7)
      expect(used.every((card) => card >= 0 && card < 52)).toBe(true)
    }
  })
})

describe('известные карты в диапазоне', () => {
  it('убирают занятые комбинации', () => {
    const { range } = parseRange('AA, AKs, QQ:0.5')
    expect(totalWeight(withoutCards(range, [As]))).toBe(3 + 3 + 3)
    expect(totalWeight(withoutCards(range, [As, Kd, Qh]))).toBe(3 + 2 + 1.5)
    expect(totalWeight(range)).toBe(6 + 4 + 3)
    expect(totalWeight(singleHand(As, Kd))).toBe(1)
  })
})
