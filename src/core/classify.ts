import { ACE, rankOf, suitOf, type Card } from './cards.ts'
import { HandRank, evaluateMasks, handRank, popcount, straightTop } from './evaluator.ts'

/**
 * Категории рук. У каждой комбинации ровно одна готовая рука (kind: 'made'),
 * а дро считаются отдельно и могут с ней пересекаться: топ-пара с флеш-дро
 * попадает и в «Топ-пару», и во «Флеш-дро».
 *
 * Готовая рука определяется вкладом карманных карт, а не доской: на K-K-7 рука 99 —
 * «карманная под топом», а не «две пары», и A-Q — «туз-хай», а не «пара королей».
 */
export const CATEGORIES = [
  { id: 'straightFlush', kind: 'made', label: 'Стрит-флеш', hint: 'Включая роял-флеш' },
  { id: 'quads', kind: 'made', label: 'Каре', hint: '' },
  { id: 'fullHouse', kind: 'made', label: 'Фулл-хаус', hint: '' },
  { id: 'flush', kind: 'made', label: 'Флеш', hint: '' },
  { id: 'straight', kind: 'made', label: 'Стрит', hint: '' },
  { id: 'set', kind: 'made', label: 'Сет', hint: 'Карманная пара и карта на доске' },
  { id: 'trips', kind: 'made', label: 'Трипс', hint: 'Одна карманная карта и пара на доске' },
  { id: 'twoPair', kind: 'made', label: 'Две пары', hint: 'Обе карманные карты совпали с доской' },
  { id: 'overpair', kind: 'made', label: 'Оверпара', hint: 'Карманная пара старше доски' },
  { id: 'topPair', kind: 'made', label: 'Топ-пара', hint: 'Пара со старшей картой доски' },
  {
    id: 'pocketBelowTop',
    kind: 'made',
    label: 'Карманная под топом',
    hint: 'Карманная пара между первой и второй картами доски'
  },
  { id: 'secondPair', kind: 'made', label: 'Вторая пара', hint: 'Пара со второй по старшинству картой доски' },
  {
    id: 'weakPair',
    kind: 'made',
    label: 'Слабая пара',
    hint: 'Пара с третьей картой доски и ниже или карманная пара ниже второй карты'
  },
  { id: 'aceHigh', kind: 'made', label: 'Туз-хай', hint: 'Нет пары, но есть туз, которого нет на доске' },
  { id: 'nothing', kind: 'made', label: 'Ничего', hint: 'Нет ни пары, ни туза. Дро считаются отдельно' },
  {
    id: 'boardPlays',
    kind: 'made',
    label: 'Играет доска',
    hint: 'На доске готовая рука от стрита и выше, карманные карты её не улучшают'
  },
  { id: 'flushDraw', kind: 'draw', label: 'Флеш-дро', hint: 'До флеша не хватает одной карты' },
  {
    id: 'openEnded',
    kind: 'draw',
    label: 'Стрит-дро, 8 аутов',
    hint: 'Двустороннее или двойной гатшот: стрит дают карты двух рангов'
  },
  { id: 'gutshot', kind: 'draw', label: 'Гатшот, 4 аута', hint: 'Стрит дают карты только одного ранга' },
  { id: 'overcards', kind: 'draw', label: 'Две оверкарты', hint: 'Пары нет, обе карты старше доски' }
] as const

export type CategoryId = (typeof CATEGORIES)[number]['id']

/** Номер бита каждой категории в маске. */
export const BIT = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, i])) as Record<CategoryId, number>
export const maskOf = (...ids: CategoryId[]): number => ids.reduce((m, id) => m | (1 << BIT[id]), 0)

/** Всё, что зависит только от доски; считается один раз на улицу. */
export interface BoardInfo {
  suitMasks: [number, number, number, number]
  rankMask: number
  /** Разные ранги доски, от старшего к младшему. */
  ranks: number[]
  countByRank: number[]
  suitCounts: number[]
  value: number
  /** Карт на доске, от 3 до 5. */
  cards: number
  isRiver: boolean
}

export function describeBoard(board: readonly Card[]): BoardInfo {
  if (board.length < 3 || board.length > 5) throw new Error('На доске должно быть от 3 до 5 карт')
  const suitMasks: BoardInfo['suitMasks'] = [0, 0, 0, 0]
  const countByRank = new Array<number>(13).fill(0)
  for (const card of board) {
    suitMasks[suitOf(card)] |= 1 << rankOf(card)
    countByRank[rankOf(card)]++
  }
  const ranks: number[] = []
  for (let r = 12; r >= 0; r--) if (countByRank[r]) ranks.push(r)
  return {
    suitMasks,
    rankMask: suitMasks[0] | suitMasks[1] | suitMasks[2] | suitMasks[3],
    ranks,
    countByRank,
    suitCounts: suitMasks.map(popcount),
    value: evaluateMasks(...suitMasks),
    cards: board.length,
    isRiver: board.length === 5
  }
}

function pairCategory(rank: number, isPocket: boolean, board: BoardInfo): CategoryId {
  const [top, second = -1] = board.ranks
  if (isPocket) return rank > top ? 'overpair' : rank > second ? 'pocketBelowTop' : 'weakPair'
  return rank === top ? 'topPair' : rank === second ? 'secondPair' : 'weakPair'
}

function madeCategory(r1: number, r2: number, value: number, board: BoardInfo): CategoryId {
  const rank = handRank(value)
  const boardRank = handRank(board.value)
  const unpaired = (): CategoryId =>
    (r1 === ACE || r2 === ACE) && board.countByRank[ACE] === 0 ? 'aceHigh' : 'nothing'

  if (board.isRiver && boardRank >= HandRank.Straight && value === board.value) return 'boardPlays'

  switch (rank) {
    case HandRank.StraightFlush:
      return 'straightFlush'
    case HandRank.Quads:
      return boardRank === HandRank.Quads ? unpaired() : 'quads'
    case HandRank.FullHouse:
      return 'fullHouse'
    case HandRank.Flush:
      return 'flush'
    case HandRank.Straight:
      return 'straight'
    case HandRank.Trips:
      if (boardRank === HandRank.Trips) return unpaired()
      return r1 === r2 ? 'set' : 'trips'
  }

  // Осталось не больше двух пар. Своя пара засчитывается, только если входит в лучшую руку:
  // на K-K-7-7 карманные тройки не играют.
  const isPocket = r1 === r2
  const own = isPocket ? [r1] : [r1, r2].filter((r) => board.countByRank[r] > 0)
  const pairs = [...own, ...board.ranks.filter((r) => board.countByRank[r] === 2)].sort((a, b) => b - a)
  const playing = own.filter((r) => pairs.indexOf(r) < 2)
  if (playing.length === 2) return 'twoPair'
  if (playing.length === 1) return pairCategory(playing[0], isPocket, board)
  return unpaired()
}

/** Маска категорий комбинации: один бит готовой руки и любые биты дро. */
export function classify(a: Card, b: Card, board: BoardInfo): number {
  const r1 = rankOf(a)
  const r2 = rankOf(b)
  const s1 = suitOf(a)
  const s2 = suitOf(b)
  const masks: [number, number, number, number] = [...board.suitMasks]
  masks[s1] |= 1 << r1
  masks[s2] |= 1 << r2

  const value = evaluateMasks(...masks)
  const made = madeCategory(r1, r2, value, board)
  let result = 1 << BIT[made]
  if (board.isRiver) return result

  const rank = handRank(value)
  if (rank < HandRank.Flush) {
    const inSuit = (suit: number): number =>
      board.suitCounts[suit] + (s1 === suit ? 1 : 0) + (s2 === suit ? 1 : 0)
    if (inSuit(s1) === 4 || inSuit(s2) === 4) result |= 1 << BIT.flushDraw
  }

  if (rank < HandRank.Straight) {
    const all = board.rankMask | (1 << r1) | (1 << r2)
    let outs = 0
    for (let r = 0; r <= ACE; r++) {
      const bit = 1 << r
      if (all & bit) continue
      const top = straightTop(all | bit)
      // Стрит, который доска соберёт и без карманных карт, дро не считается.
      if (top && top > straightTop(board.rankMask | bit)) outs++
    }
    if (outs >= 2) result |= 1 << BIT.openEnded
    else if (outs === 1) result |= 1 << BIT.gutshot
  }

  const noPair = made === 'nothing' || made === 'aceHigh'
  if (noPair && r1 !== r2 && Math.min(r1, r2) > board.ranks[0]) result |= 1 << BIT.overcards
  return result
}
