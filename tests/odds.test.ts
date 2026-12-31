import { describe, expect, it } from 'vitest'
import { betEv, bluffEv, callEv, checkEv, equityNeeded, foldsNeeded } from '../src/core/odds.ts'

describe('математика ставки', () => {
  it.each([
    [1 / 3, 25, 20],
    [1 / 2, 100 / 3, 25],
    [2 / 3, 40, 200 / 7],
    [1, 50, 100 / 3]
  ])('ставка %d банка: нужно %d%% фолдов или %d%% эквити', (size, folds, equity) => {
    expect(foldsNeeded(30, 30 * size) * 100).toBeCloseTo(folds, 10)
    expect(equityNeeded(30, 30 * size) * 100).toBeCloseTo(equity, 10)
  })

  it('на границе ставка и колл выходят в ноль', () => {
    expect(bluffEv(10, 7, foldsNeeded(10, 7))).toBeCloseTo(0, 10)
    expect(callEv(10, 7, equityNeeded(10, 7))).toBeCloseTo(0, 10)
  })

  it('примеры, посчитанные вручную', () => {
    // 0,6 · 10 − 0,4 · 5
    expect(bluffEv(10, 5, 0.6)).toBeCloseTo(4, 10)
    // 0,3 · 20 − 5
    expect(callEv(10, 5, 0.3)).toBeCloseTo(1, 10)
    // Половина фолдит (+5), 40% коллирует с моими 75% эквити (0,4 · 10), 10% рейзит (−0,5).
    expect(betEv(10, 5, { folds: 0.5, calls: 0.4, raises: 0.1 }, 0.75)).toBeCloseTo(8.5, 10)
    expect(checkEv(10, 0.7)).toBeCloseTo(7, 10)
  })

  it('без эквити при колле ставка равна чистому блефу', () => {
    expect(betEv(12, 9, { folds: 0.45, calls: 0.4, raises: 0.15 }, 0)).toBeCloseTo(bluffEv(12, 9, 0.45), 10)
  })
})
