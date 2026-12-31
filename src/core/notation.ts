import { RANKS, comboIndex, comboToString, parseCard } from './cards.ts'
import { CELL_COMBOS, GRID, cellOf, emptyRange, type Range } from './range.ts'

export interface ParsedRange {
  range: Range
  /** Фрагменты, которые не удалось понять. */
  errors: string[]
}

type Kind = 's' | 'o' | ''

interface Hand {
  hi: number
  lo: number
  kind: Kind
}

/** Русские буквы, неотличимые на вид от нужных латинских. */
const LOOKALIKES: Record<string, string> = { А: 'A', а: 'a', К: 'K', к: 'k', Т: 'T', т: 't', О: 'O', о: 'o' }

function parseHand(text: string): Hand | null {
  const match = /^([2-9TJQKA])([2-9TJQKA])([so]?)$/i.exec(text)
  if (!match) return null
  const a = RANKS.indexOf(match[1].toUpperCase())
  const b = RANKS.indexOf(match[2].toUpperCase())
  const kind = match[3].toLowerCase() as Kind
  if (a === b && kind) return null
  return { hi: Math.max(a, b), lo: Math.min(a, b), kind }
}

function cellsOf({ hi, lo, kind }: Hand): number[] {
  if (hi === lo) return [cellOf(hi, lo, false)]
  if (kind) return [cellOf(hi, lo, kind === 's')]
  return [cellOf(hi, lo, true), cellOf(hi, lo, false)]
}

/** "TT+" — пары до тузов, "A9s+" — кикер растёт до старшей карты. */
function expandPlus(hand: Hand): number[] {
  const cells: number[] = []
  if (hand.hi === hand.lo) {
    for (let r = hand.hi; r < GRID; r++) cells.push(...cellsOf({ hi: r, lo: r, kind: '' }))
  } else {
    for (let lo = hand.lo; lo < hand.hi; lo++) cells.push(...cellsOf({ ...hand, lo }))
  }
  return cells
}

/** "TT-77", "A5s-A2s" (общая старшая карта) или "T9s-65s" (одинаковый разрыв). */
function expandDash(a: Hand, b: Hand): number[] | null {
  if (a.kind !== b.kind) return null
  const [top, bottom] = a.hi > b.hi || (a.hi === b.hi && a.lo >= b.lo) ? [a, b] : [b, a]
  const cells: number[] = []
  if (top.hi - top.lo === bottom.hi - bottom.lo) {
    for (let d = 0; d <= top.hi - bottom.hi; d++) {
      cells.push(...cellsOf({ hi: top.hi - d, lo: top.lo - d, kind: top.kind }))
    }
    return cells
  }
  if (top.hi !== bottom.hi || top.hi === top.lo) return null
  for (let lo = bottom.lo; lo <= top.lo; lo++) cells.push(...cellsOf({ ...top, lo }))
  return cells
}

function combosOf(body: string): number[] | null {
  if (/^(random|any)$/i.test(body)) return CELL_COMBOS.flat()

  if (body.length === 4 && !body.includes('-')) {
    const a = parseCard(body.slice(0, 2))
    const b = parseCard(body.slice(2, 4))
    if (a !== null && b !== null) return a === b ? null : [comboIndex(a, b)]
  }

  let cells: number[] | null = null
  if (body.endsWith('+')) {
    const hand = parseHand(body.slice(0, -1))
    cells = hand && expandPlus(hand)
  } else if (body.includes('-')) {
    const parts = body.split('-')
    const a = parseHand(parts[0])
    const b = parseHand(parts[1])
    cells = parts.length === 2 && a && b ? expandDash(a, b) : null
  } else {
    const hand = parseHand(body)
    cells = hand && cellsOf(hand)
  }
  return cells && cells.flatMap((cell) => CELL_COMBOS[cell])
}

/** Разбирает запись вида "QQ+, AKs, A5s-A2s, AhKh, T9s:0.5". */
export function parseRange(text: string): ParsedRange {
  const range = emptyRange()
  const errors: string[] = []
  const tokens = text
    .replace(/[АаКкТтОо]/g, (ch) => LOOKALIKES[ch])
    .replace(/\s*([-–—])\s*/g, '-')
    .split(/[,;\s]+/)
    .filter(Boolean)

  for (const token of tokens) {
    const [body, weightText, ...extra] = token.split(':')
    const weight = weightText === undefined ? 1 : Number(weightText)
    const validWeight = weightText !== '' && weight >= 0 && weight <= 1 && extra.length === 0
    const combos = validWeight ? combosOf(body) : null
    if (!combos) {
      errors.push(token)
      continue
    }
    for (const combo of combos) range[combo] = weight
  }
  return { range, errors }
}

const weightSuffix = (weight: number): string =>
  weight === 1 ? '' : `:${Number(weight.toFixed(4))}`

/** Сворачивает диапазон в короткую запись, которую понимает parseRange. */
export function formatRange(range: Range): string {
  if (range.every((weight) => weight === 1)) return 'random'
  const out: string[] = []

  /** Вес клетки, если он одинаков у всех её комбинаций, иначе null. */
  const uniformWeight = (cell: number): number | null => {
    const combos = CELL_COMBOS[cell]
    const first = range[combos[0]]
    return combos.every((combo) => range[combo] === first) ? first : null
  }

  /** Клетки идут от сильнейшей к слабейшей; подряд идущие с одним весом склеиваются. */
  const pushLine = (cells: number[], names: string[]): void => {
    let i = 0
    while (i < cells.length) {
      const weight = uniformWeight(cells[i])
      if (weight === null) {
        for (const combo of CELL_COMBOS[cells[i]]) {
          if (range[combo] > 0) out.push(comboToString(combo) + weightSuffix(range[combo]))
        }
        i++
        continue
      }
      let end = i
      while (end + 1 < cells.length && uniformWeight(cells[end + 1]) === weight) end++
      if (weight > 0) {
        const body =
          end === i ? names[i] : i === 0 ? `${names[end]}+` : `${names[i]}-${names[end]}`
        out.push(body + weightSuffix(weight))
      }
      i = end + 1
    }
  }

  const ranksDown = Array.from({ length: GRID }, (_, i) => GRID - 1 - i)
  pushLine(
    ranksDown.map((r) => cellOf(r, r, false)),
    ranksDown.map((r) => RANKS[r] + RANKS[r])
  )
  for (const kind of ['s', 'o'] as const) {
    for (const hi of ranksDown) {
      const lows = ranksDown.filter((lo) => lo < hi)
      pushLine(
        lows.map((lo) => cellOf(hi, lo, kind === 's')),
        lows.map((lo) => RANKS[hi] + RANKS[lo] + kind)
      )
    }
  }
  return out.join(', ')
}
