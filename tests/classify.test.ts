import { describe, expect, it } from 'vitest'
import { parseCards } from '../src/core/cards.ts'
import { BIT, CATEGORIES, classify, describeBoard, maskOf, type CategoryId } from '../src/core/classify.ts'

const categories = (hand: string, board: string): CategoryId[] => {
  const [a, b] = parseCards(hand)
  const mask = classify(a, b, describeBoard(parseCards(board)))
  return CATEGORIES.filter((_, bit) => mask & (1 << bit)).map((c) => c.id)
}

describe('категории рук', () => {
  const cases: [string, string, string, CategoryId[]][] = [
    // Пары на обычном флопе
    ['топ-пара', 'As Kd', 'Ks 7d 2c', ['topPair']],
    ['вторая пара', 'As 7c', 'Ks 7d 2c', ['secondPair']],
    ['третья пара', 'As 2d', 'Ks 7d 2c', ['weakPair']],
    ['оверпара', 'As Ad', 'Ks 7d 2c', ['overpair']],
    ['99 между K и 7', '9s 9d', 'Ks 7d 2c', ['pocketBelowTop']],
    ['55 между 7 и 2', '5s 5d', 'Ks 7d 2c', ['weakPair']],
    ['сет', '7s 7h', 'Ks 7d 2c', ['set']],
    ['две пары', 'Kd 7h', 'Ks 7d 2c', ['twoPair']],
    ['туз-хай', 'As 9d', 'Ks 7d 2c', ['aceHigh']],
    ['ничего', 'Qh Jh', 'Ks 7d 2c', ['nothing']],
    ['туз на доске не считается своим', 'Ks Qd', 'As 7d 2c', ['nothing']],

    // Спаренная доска: важен вклад карманных карт
    ['оверпара на K-K-7', 'As Ad', 'Ks Kd 7c', ['overpair']],
    ['99 на K-K-7', '9s 9d', 'Ks Kd 7c', ['pocketBelowTop']],
    ['A7 на K-K-7', 'As 7d', 'Ks Kd 7c', ['secondPair']],
    ['AQ на K-K-7', 'As Qd', 'Ks Kd 7c', ['aceHigh']],
    ['трипс', 'Kh Qd', 'Ks Kd 7c', ['trips']],
    ['фулл-хаус', '7s 7h', 'Ks Kd 7c', ['fullHouse']],
    ['каре', 'Kh Kc', 'Ks Kd 7c', ['quads']],

    // Три, четыре одинаковые карты и две пары на доске
    ['AQ на K-K-K', 'As Qd', 'Ks Kd Kc', ['aceHigh']],
    ['99 на K-K-K', '9s 9d', 'Ks Kd Kc', ['fullHouse']],
    ['AQ на каре доски', 'As Qd', 'Ks Kd Kc Kh', ['aceHigh']],
    ['33 не играют на K-K-7-7', '3s 3d', 'Ks Kd 7c 7h', ['nothing']],
    ['99 играют на K-K-7-7', '9s 9d', 'Ks Kd 7c 7h', ['pocketBelowTop']],
    ['из 7-4 на 9-9-7-4 играет только семёрка', '7s 4s', '9s 9d 7c 4h', ['secondPair']],
    ['K7 на K-7-4-4', 'Kd 7h', 'Ks 7d 4c 4h', ['twoPair']],

    // Дро
    ['флеш-дро', 'Ah 5h', 'Kh 7h 2c', ['aceHigh', 'flushDraw']],
    ['топ-пара с флеш-дро', 'Ah Ks', 'Kh 7h 2h', ['topPair', 'flushDraw']],
    ['четыре масти на доске без своей', 'As 5s', 'Kh 7h 2h 9h', ['aceHigh']],
    ['двустороннее', '9s 8d', 'Tc 7h 2s', ['nothing', 'openEnded']],
    ['двойной гатшот', 'Js 5d', '9c 8h 7s', ['nothing', 'openEnded']],
    ['гатшот', 'Qs Jd', 'Ac Th 2s', ['nothing', 'gutshot']],
    ['A-K-Q-J даёт только гатшот', 'As Kd', 'Qc Jh 2s', ['aceHigh', 'gutshot', 'overcards']],
    ['колесо', 'As 4d', '5c 3h Ks', ['aceHigh', 'gutshot']],
    ['две оверкарты', 'Qs Jd', '9c 5h 2s', ['nothing', 'overcards']],
    ['стрит-дро доски не считается своим', 'Ks Kd', '5c 6h 7s 8d', ['overpair']],

    // Готовые руки и ривер
    ['стрит', 'Js Td', '9c 8h 7s', ['straight']],
    ['стрит с флеш-дро', 'Jh Th', '9h 8h 7s', ['straight', 'flushDraw']],
    ['флеш', 'Ah 5h', 'Kh 7h 2h', ['flush']],
    ['стрит-флеш', 'Jh Th', '9h 8h 7h', ['straightFlush']],
    ['на ривере дро нет', 'Ah 5h', 'Kh 7h 2c 9s 3d', ['aceHigh']],
    ['играет стрит доски', 'As Ad', '9c 8h 7s 6d 5c', ['boardPlays']],
    ['стрит старше доски', 'Ts Ad', '9c 8h 7s 6d 5c', ['straight']],
    ['играет флеш доски', '2h 3s', 'Ah Kh 9h 7h 5h', ['boardPlays']],
    ['флеш старше доски', '6h 3s', 'Ah Kh 9h 7h 5h', ['flush']],
    ['играет фулл-хаус доски', '7h As', 'Ks Kd Kc 7s 7d', ['boardPlays']],
    ['QQ улучшают фулл-хаус доски', 'Qh Qs', 'Ks Kd Kc 7s 7d', ['fullHouse']]
  ]
  it.each(cases)('%s: %s на %s', (_name, hand, board, expected) => {
    expect(categories(hand, board)).toEqual(expected)
  })
})

/** Частоты руки по всем 19 600 флопам, в процентах. */
function flopFrequencies(hand: string): (...ids: CategoryId[]) => number {
  const [a, b] = parseCards(hand)
  const deck = Array.from({ length: 52 }, (_, i) => i).filter((card) => card !== a && card !== b)
  const masks: number[] = []
  for (let i = 0; i < 50; i++) {
    for (let j = i + 1; j < 50; j++) {
      for (let k = j + 1; k < 50; k++) {
        masks.push(classify(a, b, describeBoard([deck[i], deck[j], deck[k]])))
      }
    }
  }
  expect(masks.length).toBe(19_600)
  return (...ids) => (masks.filter((mask) => mask & maskOf(...ids)).length / masks.length) * 100
}

describe('частоты по всем флопам совпадают с известными', () => {
  it('карманная пара', () => {
    const freq = flopFrequencies('8s 8d')
    expect(freq('set')).toBeCloseTo(10.775, 2)
    expect(freq('fullHouse')).toBeCloseTo(0.98, 2)
    expect(freq('quads')).toBeCloseTo(0.245, 2)
  })

  it('одномастная рука', () => {
    const freq = flopFrequencies('Ah 9h')
    expect(freq('flush', 'straightFlush')).toBeCloseTo(0.842, 2)
    expect(freq('flushDraw')).toBeCloseTo(10.944, 2)
    expect(freq('twoPair')).toBeCloseTo(2.02, 2)
    expect(freq('trips')).toBeCloseTo(1.347, 2)
  })

  it('каждая рука попадает ровно в одну готовую категорию', () => {
    const made = CATEGORIES.filter((c) => c.kind === 'made').reduce((m, c) => m | (1 << BIT[c.id]), 0)
    let seed = 99
    const random = (n: number): number => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
      return Math.floor((seed / 0x80000000) * n)
    }
    for (let n = 0; n < 50_000; n++) {
      const cards = new Set<number>()
      while (cards.size < 5 + (n % 3)) cards.add(random(52))
      const [a, b, ...board] = cards
      const bits = classify(a, b, describeBoard(board)) & made
      if (bits === 0 || bits & (bits - 1)) throw new Error(`Готовых категорий не одна: ${[...cards]}`)
    }
  })
})
