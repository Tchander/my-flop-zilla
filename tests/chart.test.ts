import { describe, expect, it } from 'vitest'
import {
  actionRanges,
  findGaps,
  openingRange,
  playedRange,
  readChart,
  replaceAction,
  splitOf,
  strayHands,
  type Chart
} from '../src/core/chart.ts'
import { CELL_COMBOS, CELL_NAMES } from '../src/core/range.ts'
import { parseRange } from '../src/core/notation.ts'

const chart = (...actions: string[]): Chart => ({ id: 'c1', name: 'BB vs BTN', spot: 'vsOpen', actions, from: null })
const combo = (hand: string): number => CELL_COMBOS[CELL_NAMES.indexOf(hand)][0]
const split = (c: Chart, hand: string): number[] => splitOf(actionRanges(c), combo(hand))
const gaps = (...actions: string[]): string[] => findGaps(actionRanges(chart(...actions))).map((gap) => gap.hand)

describe('чарт с действиями', () => {
  it('остаток после действий — пас', () => {
    const c = chart('QQ+, A5s:0.5', 'JJ-22, A5s:0.25')
    expect(split(c, 'AA')).toEqual([1, 0, 0])
    expect(split(c, 'A5s')).toEqual([0.5, 0.25, 0.25])
    expect(split(c, '72o')).toEqual([0, 0, 1])
  })

  it('новое действие забирает руку у остальных', () => {
    const c = replaceAction(chart('QQ+', 'JJ-22'), 0, parseRange('JJ+').range)
    expect(c.actions).toEqual(['JJ+', 'TT-22'])
    const half = replaceAction(chart('QQ+', 'JJ-22'), 0, parseRange('QQ+, JJ:0.3').range)
    expect(split(half, 'JJ')).toEqual([0.3, 0.7, 0])
  })

  it('не трогает остальных, пока в сумме не больше 100%', () => {
    const c = replaceAction(chart('A5s:0.5', 'A5s:0.25'), 0, parseRange('A5s:0.75').range)
    expect(split(c, 'A5s')).toEqual([0.75, 0.25, 0])
  })
})

describe('пропущенные руки', () => {
  it('находит пару, выпавшую из обоих действий', () => {
    expect(gaps('TT+, 88-77:0.5', '88-77:0.5, 66-22')).toEqual(['99'])
  })
  it('находит дырки среди одномастных и разномастных', () => {
    expect(gaps('AKs, AJs, KQo', 'KTo')).toEqual(['AQs', 'KJo'])
  })
  it('замечает и частичный пропуск', () => {
    expect(gaps('', 'KJs:0.5, KTs')).toEqual(['KQs', 'KJs'])
  })
  it('A5 без A6 — обычная игра, а не пропуск', () => {
    expect(gaps('A5s-A4s', 'ATs+, A5o')).toEqual([])
  })
  it('в ровном чарте пропусков нет', () => {
    expect(gaps('', '66+, A4s+, A3s-A2s:0.5, K9s+, Q9s+, J9s+, T9s:0.5, AJo+, ATo:0.5, KQo, KJo:0.5')).toEqual([])
  })
})

describe('ответ на 3-бет', () => {
  const opening: Chart = { id: 'o1', name: 'UTG open', spot: 'open', actions: ['88+, AKs, ATs:0.5, AQo+'], from: null }
  const defence: Chart = { id: 'd1', name: 'UTG vs 3bet', spot: 'vs3bet', actions: ['KK+, ATs:0.5', 'QQ-99'], from: 'o1' }
  const opened = openingRange(defence, [opening, defence])

  it('частоты относятся к открытым рукам', () => {
    const [fourBet] = actionRanges(defence)
    expect(playedRange(fourBet, opened)[combo('ATs')]).toBe(0.25)
    expect(playedRange(fourBet, opened)[combo('AA')]).toBe(1)
    expect(playedRange(fourBet, null)[combo('ATs')]).toBe(0.5)
  })

  it('без связи или после удаления открытия диапазона нет', () => {
    expect(openingRange({ ...defence, from: null }, [opening])).toBeNull()
    expect(openingRange(defence, [])).toBeNull()
    expect(openingRange({ ...defence, from: 'd1' }, [opening, defence])).toBeNull()
  })

  it('показывает руки, которые не открываются', () => {
    expect(strayHands(actionRanges(defence), opened)).toEqual([])
    expect(strayHands(actionRanges({ ...defence, actions: ['KK+, A5s', '22'] }), opened)).toEqual(['A5s', '22'])
  })

  it('не считает пропуском руки вне опена', () => {
    const ranges = actionRanges({ ...defence, actions: ['', 'QQ+, TT, 77'] })
    expect(findGaps(ranges, opened).map(({ hand }) => hand)).toEqual(['JJ'])
  })
})

describe('чтение чарта', () => {
  it('у чартов прежней версии связи нет', () => {
    const { from: _from, ...old } = chart('QQ+', 'JJ-22')
    expect(readChart(old)?.from).toBeNull()
    expect(readChart({ ...old, from: 'o1' })?.from).toBe('o1')
  })

  it('принимает верный и отвергает испорченный', () => {
    const c = chart('QQ+', 'JJ-22')
    expect(readChart(JSON.parse(JSON.stringify({ ...c, extra: 1 })))).toEqual(c)
    for (const broken of [null, {}, { ...c, spot: 'x' }, { ...c, actions: ['AA'] }, { ...c, actions: ['AA', 1] }, { ...c, id: '' }]) {
      expect(readChart(broken)).toBeNull()
    }
  })
})
