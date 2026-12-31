import { describe, expect, it } from 'vitest'
import { parseCards } from '../src/core/cards.ts'
import { HandRank, evaluate, evaluateMasks, handRank } from '../src/core/evaluator.ts'

const value = (text: string): number => evaluate(parseCards(text))

describe('оценка силы руки', () => {
  it('даёт известное число рук каждого ранга среди всех 2 598 960 пятикарточных', () => {
    const counts = new Array<number>(9).fill(0)
    const m = [0, 0, 0, 0]
    const add = (card: number): void => void (m[card & 3] |= 1 << (card >> 2))
    const remove = (card: number): void => void (m[card & 3] &= ~(1 << (card >> 2)))
    for (let a = 0; a < 52; a++) {
      add(a)
      for (let b = a + 1; b < 52; b++) {
        add(b)
        for (let c = b + 1; c < 52; c++) {
          add(c)
          for (let d = c + 1; d < 52; d++) {
            add(d)
            for (let e = d + 1; e < 52; e++) {
              add(e)
              counts[evaluateMasks(m[0], m[1], m[2], m[3]) >> 20]++
              remove(e)
            }
            remove(d)
          }
          remove(c)
        }
        remove(b)
      }
      remove(a)
    }
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40])
  })

  it('на семи картах совпадает с лучшей из 21 пятикарточной руки', () => {
    let seed = 12345
    const random = (n: number): number => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
      return Math.floor((seed / 0x80000000) * n)
    }
    const deck = Array.from({ length: 52 }, (_, i) => i)
    for (let n = 0; n < 30_000; n++) {
      for (let i = 0; i < 7; i++) {
        const j = i + random(52 - i)
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
      }
      const seven = deck.slice(0, 7)
      let best = 0
      for (let i = 0; i < 7; i++) {
        for (let j = i + 1; j < 7; j++) {
          best = Math.max(best, evaluate(seven.filter((_, k) => k !== i && k !== j)))
        }
      }
      if (evaluate(seven) !== best) throw new Error(`Расхождение на картах ${seven.join(' ')}`)
    }
  })

  it('сравнивает кикеры, стриты и дележи', () => {
    expect(value('As Ks 7d 7c 2h')).toBeGreaterThan(value('As Qs 7h 7s 2d'))
    expect(handRank(value('As 2d 3c 4h 5s'))).toBe(HandRank.Straight)
    expect(value('2s 3d 4c 5h 6s')).toBeGreaterThan(value('As 2d 3c 4h 5s'))
    expect(handRank(value('Qs Kd Ac 2h 3s'))).toBe(HandRank.HighCard)
    expect(value('Ks Kd 7c 7h 2s 2d Ac')).toBe(value('Kc Kh 7s 7d As'))
  })
})
