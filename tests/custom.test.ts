import { describe, expect, it } from 'vitest'
import { CALL, NO_FILTER, NO_FILTERS, RAISE, analyze, setFrequency, withoutCategory } from '../src/core/analysis.ts'
import { RANKS, parseCards } from '../src/core/cards.ts'
import { classify, describeBoard } from '../src/core/classify.ts'
import {
  FIRST_CUSTOM_BIT,
  MAX_CUSTOM,
  compileCategory,
  problemWith,
  readCategory,
  type CustomCategory
} from '../src/core/custom.ts'
import { parseRange } from '../src/core/notation.ts'

const rank = (letter: string): number => RANKS.indexOf(letter)
const build = (parts: Partial<CustomCategory>): CustomCategory => ({
  id: 'own-1',
  name: 'Своя',
  made: [],
  draws: {},
  kicker: null,
  flushTop: null,
  hands: '',
  ...parts
})
const fits = (parts: Partial<CustomCategory>, hand: string, board: string): boolean => {
  const [a, b] = parseCards(hand)
  const info = describeBoard(parseCards(board))
  return compileCategory(build(parts)).matches(a, b, classify(a, b, info), info)
}

describe('условия своей категории', () => {
  it('кикер топ-пары', () => {
    const strong = { made: ['topPair' as const], kicker: { from: rank('J'), to: rank('A') } }
    expect(fits(strong, 'Ah Kd', 'Ks 7d 2c')).toBe(true)
    expect(fits(strong, 'Kd Jh', 'Ks 7d 2c')).toBe(true)
    expect(fits(strong, 'Kd Th', 'Ks 7d 2c')).toBe(false)
    expect(fits(strong, 'As 7c', 'Ks 7d 2c')).toBe(false)
    // Пара тузов: кикером служит вторая карта, хотя она и младше.
    expect(fits(strong, 'Ah Td', 'As 7d 2c')).toBe(false)
    expect(fits(strong, 'Ah Kd', 'As 7d 2c')).toBe(true)
  })

  it('кикер не мешает рукам, у которых его нет, если они выбраны явно', () => {
    const parts = { made: ['topPair' as const, 'overpair' as const], kicker: { from: rank('J'), to: rank('A') } }
    expect(fits(parts, 'As Ad', 'Ks 7d 2c')).toBe(true)
    // Карманная пара среди слабых пар кикера не имеет и под условие не подходит.
    expect(fits({ made: ['weakPair'], kicker: { from: rank('2'), to: rank('A') } }, '5s 5d', 'Ks 7d 2c')).toBe(false)
    expect(fits({ kicker: { from: rank('J'), to: rank('A') } }, 'As Ad', 'Ks 7d 2c')).toBe(false)
  })

  it('кикер трипса и туз-хая', () => {
    const jackUp = { from: rank('J'), to: rank('A') }
    expect(fits({ made: ['trips'], kicker: jackUp }, 'Kh Qd', 'Ks Kd 7c')).toBe(true)
    expect(fits({ made: ['trips'], kicker: jackUp }, 'Kh 9d', 'Ks Kd 7c')).toBe(false)
    expect(fits({ made: ['aceHigh'], kicker: jackUp }, 'As Qd', 'Ks 7d 2c')).toBe(true)
    expect(fits({ made: ['aceHigh'], kicker: jackUp }, 'As 9d', 'Ks 7d 2c')).toBe(false)
  })

  it('сила флеш-дро считается с учётом карт на доске', () => {
    const nut = { draws: { flushDraw: true }, flushTop: 1 }
    expect(fits(nut, 'Ah 5h', 'Kh 7h 2c')).toBe(true)
    expect(fits(nut, 'Qh Jh', 'Kh 7h 2c')).toBe(false)
    expect(fits({ ...nut, flushTop: 2 }, 'Qh Jh', 'Kh 7h 2c')).toBe(true)
    // Туз и король на доске — натсовая теперь дама.
    expect(fits(nut, 'Qh 3h', 'Ah Kh 2c')).toBe(true)
    expect(fits(nut, 'As Kd', 'Kh 7h 2c')).toBe(false)
    expect(fits({ made: ['flush'], flushTop: 1 }, 'Ah 3h', 'Kh 7h 2h')).toBe(true)
  })

  it('дро могут требоваться и запрещаться', () => {
    expect(fits({ draws: { flushDraw: true, gutshot: true } }, 'Qh Jh', 'Ah Th 2s')).toBe(true)
    expect(fits({ draws: { flushDraw: true, gutshot: true } }, 'Qh 3h', 'Ah Th 2s')).toBe(false)
    expect(fits({ made: ['topPair'], draws: { flushDraw: false } }, 'Ah Ks', 'Kh 7h 2h')).toBe(false)
    expect(fits({ made: ['topPair'], draws: { flushDraw: false } }, 'As Kd', 'Kh 7h 2h')).toBe(true)
  })

  it('бэкдор флеш-дро есть только на флопе', () => {
    const backdoor = { draws: { backdoorFlush: true } }
    expect(fits(backdoor, 'Ah 5h', 'Kh 7d 2c')).toBe(true)
    expect(fits(backdoor, 'Ah 5s', 'Kh 7h 2c')).toBe(true)
    expect(fits(backdoor, 'Ah 5h', 'Kh 7h 2c')).toBe(false)
    expect(fits(backdoor, 'As 5d', 'Kh 7h 2h')).toBe(false)
    expect(fits(backdoor, 'Ah 5h', 'Kh 7d 2c 9s')).toBe(false)
  })

  it('можно ограничить конкретными руками', () => {
    const parts = { made: ['topPair' as const], hands: 'AK, KQs' }
    expect(fits(parts, 'As Kd', 'Ks 7d 2c')).toBe(true)
    expect(fits(parts, 'Kd Qd', 'Ks 7d 2c')).toBe(true)
    expect(fits(parts, 'Kd Qh', 'Ks 7d 2c')).toBe(false)
  })
})

describe('своя категория в группах', () => {
  const strong = build({ made: ['topPair'], kicker: { from: rank('J'), to: rank('A') } })
  const weak = build({ id: 'own-2', made: ['topPair'], kicker: { from: rank('2'), to: rank('T') } })
  const board = parseCards('Ks 7d 2c')
  const run = (rules: [string, number, number][], customs = [strong, weak], hands = 'AK, KTs, 77'): ReturnType<typeof analyze>[number] => {
    const flop = rules.reduce((filter, [id, group, f]) => setFrequency(filter, id, group, f), NO_FILTER)
    return analyze(parseRange(hands).range, board, { ...NO_FILTERS, flop }, customs.map(compileCategory))[0]
  }

  it('считает комбинации', () => {
    const flop = run([])
    expect(flop.counts[FIRST_CUSTOM_BIT]).toBe(12)
    expect(flop.counts[FIRST_CUSTOM_BIT + 1]).toBe(3)
  })

  it('заменяет встроенную в обе стороны, даже если встроенная в старшей группе', () => {
    const raiseWeakCalled = run([
      ['topPair', RAISE, 1],
      ['own-2', CALL, 1]
    ])
    expect(raiseWeakCalled.groupTotals).toEqual([12, 3, 0])
    const callStrongRaised = run([
      ['topPair', CALL, 1],
      ['own-1', RAISE, 0.5]
    ])
    // Половина AK рейзит, а вторая ни в какой группе: правило «топ-пара» к ним уже не относится.
    expect(callStrongRaised.groupTotals).toEqual([6, 3, 0])
  })

  it('без частот встроенную не трогает', () => {
    expect(run([['topPair', CALL, 1]]).groupTotals).toEqual([0, 15, 0])
  })

  it('не отменяет категории, которых не касается', () => {
    const backdoor = build({ draws: { backdoorFlush: true } })
    const flop = run(
      [
        ['topPair', CALL, 1],
        ['own-1', CALL, 0.5]
      ],
      [backdoor],
      'AK'
    )
    expect(flop.groupTotals[CALL]).toBe(12)
  })

  it('заданная только руками отменяет все встроенные', () => {
    const flop = run(
      [
        ['topPair', RAISE, 1],
        ['own-1', CALL, 1]
      ],
      [build({ hands: 'AKs' })],
      'AK'
    )
    expect(flop.groupTotals).toEqual([9, 3, 0])
  })

  it('последняя из возможных категорий тоже работает', () => {
    const many = Array.from({ length: MAX_CUSTOM }, (_, i) => build({ id: `own-${i}`, made: ['set'] }))
    const flop = run([[`own-${MAX_CUSTOM - 1}`, CALL, 1]], many)
    expect(flop.counts.at(-1)).toBe(3)
    expect(flop.groupTotals).toEqual([0, 3, 0])
  })

  it('удалённая категория исчезает из правил', () => {
    const filters = { ...NO_FILTERS, flop: setFrequency(NO_FILTER, 'own-1', CALL, 1) }
    expect(withoutCategory(filters, 'own-1').flop.splits).toEqual({})
    // Правило без категории не считается фильтром.
    expect(analyze(parseRange('AK').range, board, filters)[0].filtered).toBe(false)
  })
})

describe('проверка и чтение', () => {
  it('объясняет, что не так', () => {
    expect(problemWith(build({}))).toContain('условие')
    expect(problemWith(build({ name: ' ', made: ['set'] }))).toContain('название')
    expect(problemWith(build({ hands: 'AK, XX' }))).toContain('XX')
    expect(problemWith(build({ kicker: { from: 12, to: 3 } }))).toContain('Кикер')
    expect(problemWith(build({ made: ['set'] }))).toBeNull()
    expect(problemWith(build({ draws: { gutshot: false } }))).toBeNull()
  })

  it('читает сохранённое и отвергает испорченное', () => {
    const category = build({ made: ['topPair'], draws: { flushDraw: false }, kicker: { from: 9, to: 12 }, flushTop: 2 })
    expect(readCategory(JSON.parse(JSON.stringify({ ...category, extra: 1 })))).toEqual(category)
    for (const broken of [
      null,
      {},
      { ...category, id: 'topPair' },
      { ...category, made: ['flushDraw'] },
      { ...category, draws: { flushDraw: 'да' } },
      { ...category, kicker: { from: 9, to: 40 } },
      { ...category, flushTop: 0 },
      { ...category, hands: undefined }
    ]) {
      expect(readCategory(broken)).toBeNull()
    }
  })
})
