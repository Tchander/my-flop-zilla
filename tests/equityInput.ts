import { parseCards } from '../src/core/cards.ts'
import { computeEquity, type EquityInput, type EquityResult } from '../src/core/equity.ts'
import { parseRange } from '../src/core/notation.ts'

export const input = (hero: string, villain: string, board = '', dead = ''): EquityInput => ({
  hero: parseRange(hero).range,
  villain: parseRange(villain).range,
  board: parseCards(board),
  dead: parseCards(dead)
})
export const equity = (...args: Parameters<typeof input>): EquityResult => computeEquity(input(...args))!
