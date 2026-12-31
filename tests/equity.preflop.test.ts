import { describe, expect, it } from 'vitest'
import { computeEquity, equitySteps } from '../src/core/equity.ts'
import { equity, input } from './equityInput.ts'

describe('эквити на префлопе', () => {
  it('рука против пары считается точно', () => {
    const result = equity('AsAh', 'KK')
    expect(result.exact).toBe(true)
    expect(result.equity * 100).toBeCloseTo(81.946, 2)
  })

  // Известные табличные значения; допуск — четыре стандартные ошибки.
  // Масти против диапазона без мастей роли не играют, поэтому хватает одной комбинации.
  it.each([
    ['AsAh', 'random', 85.204],
    ['AKs', 'QQ', 46.21],
    ['7s2h', 'random', 34.58]
  ])('%s против %s близко к табличному %d', (hero, villain, expected) => {
    const result = equity(hero, villain)
    expect(result.exact).toBe(false)
    expect(Math.abs(result.equity * 100 - expected)).toBeLessThan(Math.max(result.error * 400, 0.2))
  })

  it('повторный расчёт даёт то же число, а стороны дополняют друг друга до 100%', () => {
    const a = equity('99+, AQs+', '22+, ATs+')
    expect(equity('99+, AQs+', '22+, ATs+')).toEqual(a)
    const b = equity('22+, ATs+', '99+, AQs+')
    expect(a.equity + b.equity).toBeCloseTo(1, 10)
  })
})

describe('границы', () => {
  it('без возможных пар рук результата нет', () => {
    expect(computeEquity(input('AsAh', 'AsKs'))).toBeNull()
    expect(computeEquity(input('', 'AA'))).toBeNull()
    expect(computeEquity(input('AA', 'KK', 'Ks Kd Kh'))).toBeNull()
    expect(computeEquity(input('AsAh', 'KK', '', 'As'))).toBeNull()
  })

  it('отдаёт промежуточные оценки, пока считает выборку', () => {
    const steps = [...equitySteps(input('AKs', 'QQ'))].filter((step) => step !== null)
    expect(steps.length).toBeGreaterThan(10)
    expect(steps.slice(0, -1).every((step) => !step.done)).toBe(true)
    expect(steps.at(-1)!.done).toBe(true)
  })
})
