import { COMBO_COUNT, COMBO_HI, COMBO_LO, DECK_SIZE, rankOf, suitOf, type Card } from './cards.ts'
import { evaluateMasks } from './evaluator.ts'
import type { Range } from './range.ts'

export interface EquityInput {
  hero: Range
  villain: Range
  /** Пусто (префлоп) или 3–5 карт. */
  board: readonly Card[]
  dead: readonly Card[]
}

/** Все доли — от 0 до 1, со стороны hero. */
export interface EquityResult {
  equity: number
  win: number
  tie: number
  /** Перебраны все доезды; иначе это оценка по случайным доскам. */
  exact: boolean
  /** Стандартная ошибка эквити для оценки, 0 для точного расчёта. */
  error: number
  done: boolean
}

export interface HandEquity {
  combo: number
  /** Вес руки в диапазоне. */
  weight: number
  equity: number
}

/** Столько оценок рук делается между передышками генератора (единицы миллисекунд). */
const STEP = 60_000
/** До стольких оценок рук перебираем все доски, дальше — случайная выборка. */
const EXACT_LIMIT = 25_000_000
const SAMPLE_LIMIT = 40_000_000
const TARGET_ERROR = 0.0005
const BATCHES = 40

const choose = (n: number, k: number): number => {
  let result = 1
  for (let i = 0; i < k; i++) result = (result * (n - i)) / (i + 1)
  return Math.round(result)
}

/** Считает исход всех пар рук на готовой доске и копит суммы для каждой руки hero. */
class Showdown {
  readonly size: number
  private readonly combos: number[] = []
  /** По каждой руке hero: вес побеждённых, поделённых и всех встреченных рук villain. */
  private readonly wins: Float64Array
  private readonly ties: Float64Array
  private readonly totals: Float64Array
  private readonly hi: Uint8Array
  private readonly lo: Uint8Array
  private readonly heroWeight: Float64Array
  private readonly villainWeight: Float64Array
  /** Маски рангов каждой комбинации по мастям, по 4 числа подряд. */
  private readonly masks: Int32Array
  private readonly heroOnly: number[] = []
  private readonly villainOnly: number[] = []
  private readonly direct: boolean

  private readonly keys: Float64Array
  private readonly values: Int32Array
  private readonly liveByCard = new Float64Array(DECK_SIZE)
  private readonly lowerByCard = new Float64Array(DECK_SIZE)
  private readonly groupByCard = new Float64Array(DECK_SIZE)

  constructor(hero: Range, villain: Range, blocked: Uint8Array) {
    const { combos } = this
    for (let c = 0; c < COMBO_COUNT; c++) {
      if ((hero[c] > 0 || villain[c] > 0) && !blocked[COMBO_HI[c]] && !blocked[COMBO_LO[c]]) combos.push(c)
    }
    this.size = combos.length
    this.hi = Uint8Array.from(combos, (c) => COMBO_HI[c])
    this.lo = Uint8Array.from(combos, (c) => COMBO_LO[c])
    this.heroWeight = Float64Array.from(combos, (c) => hero[c])
    this.villainWeight = Float64Array.from(combos, (c) => villain[c])
    this.masks = new Int32Array(this.size * 4)
    this.keys = new Float64Array(this.size)
    this.values = new Int32Array(this.size)
    this.wins = new Float64Array(this.size)
    this.ties = new Float64Array(this.size)
    this.totals = new Float64Array(this.size)
    for (let i = 0; i < this.size; i++) {
      this.masks[i * 4 + suitOf(this.hi[i])] |= 1 << rankOf(this.hi[i])
      this.masks[i * 4 + suitOf(this.lo[i])] |= 1 << rankOf(this.lo[i])
      if (this.heroWeight[i] > 0) this.heroOnly.push(i)
      if (this.villainWeight[i] > 0) this.villainOnly.push(i)
    }
    // Для одной-двух рук простой перебор пар быстрее сортировки.
    this.direct = Math.min(this.heroOnly.length, this.villainOnly.length) <= 4
  }

  /** Есть ли хоть одна пара рук без общих карт. */
  hasMatchup(): boolean {
    return this.heroOnly.some((h) => this.villainOnly.some((v) => !this.overlap(h, v)))
  }

  /** Карты, которые есть во всех руках одной из сторон: на доску они выйти не могут. */
  fixedCards(): Card[] {
    const common = (side: number[]): Card[] =>
      side.length === 0
        ? []
        : [this.hi[side[0]], this.lo[side[0]]].filter((card) =>
            side.every((i) => this.hi[i] === card || this.lo[i] === card)
          )
    return [...common(this.heroOnly), ...common(this.villainOnly)]
  }

  /** Суммы по всему диапазону hero с учётом весов его рук. */
  sums(): { win: number; tie: number; total: number } {
    const sums = { win: 0, tie: 0, total: 0 }
    for (const h of this.heroOnly) {
      sums.win += this.heroWeight[h] * this.wins[h]
      sums.tie += this.heroWeight[h] * this.ties[h]
      sums.total += this.heroWeight[h] * this.totals[h]
    }
    return sums
  }

  /** Эквити каждой руки hero от сильнейшей к слабейшей. */
  hands(): HandEquity[] {
    return this.heroOnly
      .filter((h) => this.totals[h] > 0)
      .map((h) => ({
        combo: this.combos[h],
        weight: this.heroWeight[h],
        equity: (this.wins[h] + this.ties[h] / 2) / this.totals[h]
      }))
      .sort((a, b) => b.equity - a.equity || b.combo - a.combo)
  }

  private overlap(a: number, b: number): boolean {
    const { hi, lo } = this
    return hi[a] === hi[b] || hi[a] === lo[b] || lo[a] === hi[b] || lo[a] === lo[b]
  }

  play(board: Int32Array, onBoard: Uint8Array): void {
    const { size, hi, lo, masks, values } = this
    const [c, d, h, s] = [board[0], board[1], board[2], board[3]]
    for (let i = 0; i < size; i++) {
      values[i] =
        onBoard[hi[i]] || onBoard[lo[i]]
          ? -1
          : evaluateMasks(c | masks[i * 4], d | masks[i * 4 + 1], h | masks[i * 4 + 2], s | masks[i * 4 + 3])
    }
    if (this.direct) this.playPairs()
    else this.playSorted()
  }

  private playPairs(): void {
    const { values, villainWeight } = this
    for (const h of this.heroOnly) {
      if (values[h] < 0) continue
      for (const v of this.villainOnly) {
        if (values[v] < 0 || this.overlap(h, v)) continue
        const weight = villainWeight[v]
        this.totals[h] += weight
        if (values[h] > values[v]) this.wins[h] += weight
        else if (values[h] === values[v]) this.ties[h] += weight
      }
    }
  }

  private playSorted(): void {
    const { size, hi, lo, heroWeight, villainWeight, values, keys } = this
    const { liveByCard, lowerByCard, groupByCard } = this
    liveByCard.fill(0)
    lowerByCard.fill(0)
    let live = 0
    let count = 0
    for (let i = 0; i < size; i++) {
      if (values[i] < 0) continue
      // Сила в старших разрядах, номер комбинации в младших 11 битах.
      keys[count++] = values[i] * 2048 + i
      const weight = villainWeight[i]
      if (weight > 0) {
        live += weight
        liveByCard[hi[i]] += weight
        liveByCard[lo[i]] += weight
      }
    }
    const sorted = keys.subarray(0, count).sort()

    let lower = 0
    let start = 0
    while (start < count) {
      const value = Math.floor(sorted[start] / 2048)
      let end = start
      let group = 0
      for (; end < count; end++) {
        const i = sorted[end] - value * 2048
        if (i >= 2048) break
        const weight = villainWeight[i]
        if (weight > 0) {
          group += weight
          groupByCard[hi[i]] += weight
          groupByCard[lo[i]] += weight
        }
      }
      for (let k = start; k < end; k++) {
        const i = sorted[k] - value * 2048
        if (heroWeight[i] === 0) continue
        const a = hi[i]
        const b = lo[i]
        // Руки с общей картой невозможны. Точно такая же рука вычтена дважды — возвращаем её раз;
        // среди более слабых её нет, поэтому там поправка не нужна.
        const same = villainWeight[i]
        this.wins[i] += lower - lowerByCard[a] - lowerByCard[b]
        this.ties[i] += group - groupByCard[a] - groupByCard[b] + same
        this.totals[i] += live - liveByCard[a] - liveByCard[b] + same
      }
      for (let k = start; k < end; k++) {
        const i = sorted[k] - value * 2048
        const weight = villainWeight[i]
        if (weight === 0) continue
        lower += weight
        lowerByCard[hi[i]] += weight
        lowerByCard[lo[i]] += weight
        groupByCard[hi[i]] = 0
        groupByCard[lo[i]] = 0
      }
      start = end
    }
  }
}

/** Небольшой генератор случайных чисел с зерном: одинаковый запрос даёт одинаковый ответ. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Progress {
  showdown: Showdown
  exact: boolean
  error: number
  done: boolean
}

/**
 * Разыгрывает диапазон против диапазона. Постфлоп и небольшие префлоп-споты считаются точно,
 * остальной префлоп — по случайным доскам, пока ошибка не станет меньше `targetError`.
 *
 * Генератор отдаёт null, пока показывать нечего, и промежуточные оценки по ходу выборки;
 * последнее значение — итог (null, если руки сторон несовместимы).
 */
function* simulate(
  input: EquityInput,
  sampleLimit = SAMPLE_LIMIT,
  targetError = TARGET_ERROR
): Generator<Progress | null, void> {
  const { hero, villain, board, dead } = input
  if (board.length === 1 || board.length === 2 || board.length > 5) throw new Error('Неполная доска')

  const onBoard = new Uint8Array(DECK_SIZE)
  const blocked = new Uint8Array(DECK_SIZE)
  const masks = new Int32Array(4)
  const deal = (card: Card): void => {
    onBoard[card] = 1
    masks[suitOf(card)] |= 1 << rankOf(card)
  }
  const undeal = (card: Card): void => {
    onBoard[card] = 0
    masks[suitOf(card)] &= ~(1 << rankOf(card))
  }
  for (const card of board) {
    deal(card)
    blocked[card] = 1
  }
  for (const card of dead) blocked[card] = 1

  const showdown = new Showdown(hero, villain, blocked)
  const missing = 5 - board.length
  for (const card of showdown.fixedCards()) blocked[card] = 1
  const deck: Card[] = []
  for (let card = 0; card < DECK_SIZE; card++) if (!blocked[card]) deck.push(card)
  if (deck.length < missing || !showdown.hasMatchup()) {
    yield null
    return
  }

  const snapshot = (exact: boolean, error: number, done: boolean): Progress => ({ showdown, exact, error, done })
  const perStep = Math.max(1, Math.floor(STEP / showdown.size))
  let sincePause = 0

  if (missing <= 2 || choose(deck.length, missing) * showdown.size <= EXACT_LIMIT) {
    const picked = Array.from({ length: missing }, (_, i) => i)
    for (const i of picked) deal(deck[i])
    while (true) {
      showdown.play(masks, onBoard)
      if (++sincePause >= perStep) {
        sincePause = 0
        yield null
      }
      // Следующее сочетание карт доезда в лексикографическом порядке.
      let slot = missing - 1
      while (slot >= 0 && picked[slot] === deck.length - missing + slot) slot--
      if (slot < 0) break
      for (let k = slot; k < missing; k++) undeal(deck[picked[k]])
      picked[slot]++
      for (let k = slot + 1; k < missing; k++) picked[k] = picked[k - 1] + 1
      for (let k = slot; k < missing; k++) deal(deck[picked[k]])
    }
    yield showdown.sums().total > 0 ? snapshot(true, 0, true) : null
    return
  }

  const random = seeded(20261231)
  const batchSize = Math.max(50, Math.floor(sampleLimit / showdown.size / BATCHES))
  const batches: number[] = []
  let before = showdown.sums()
  while (batches.length < BATCHES) {
    for (let n = 0; n < batchSize; n++) {
      for (let i = 0; i < missing; i++) {
        const j = i + Math.floor(random() * (deck.length - i))
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
        deal(deck[i])
      }
      showdown.play(masks, onBoard)
      for (let i = 0; i < missing; i++) undeal(deck[i])
      if (++sincePause >= perStep) {
        sincePause = 0
        yield batches.length > 1 ? snapshot(false, standardError(batches), false) : null
      }
    }
    const after = showdown.sums()
    const total = after.total - before.total
    if (total > 0) batches.push((after.win - before.win + (after.tie - before.tie) / 2) / total)
    before = after
    if (batches.length >= 10 && standardError(batches) <= targetError) break
  }
  yield snapshot(false, standardError(batches), true)
}

function standardError(batches: number[]): number {
  const mean = batches.reduce((a, b) => a + b, 0) / batches.length
  const variance = batches.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (batches.length - 1)
  return Math.sqrt(variance / batches.length)
}

export function* equitySteps(input: EquityInput): Generator<EquityResult | null, void> {
  for (const progress of simulate(input)) {
    if (!progress) {
      yield null
      continue
    }
    const { showdown, exact, error, done } = progress
    const { win, tie, total } = showdown.sums()
    yield { equity: (win + tie / 2) / total, win: win / total, tie: tie / total, exact, error, done }
  }
}

/** Эквити каждой руки обеих сторон против диапазона другой стороны. */
export interface CurveResult {
  hero: HandEquity[]
  villain: HandEquity[]
  exact: boolean
  done: boolean
}

/** Для графика важна каждая рука, а не среднее, поэтому выборка идёт до конца. */
const CURVE_SAMPLES = 15_000_000

export function* curveSteps(input: EquityInput): Generator<CurveResult | null, void> {
  const sides: { hands: HandEquity[]; exact: boolean }[] = []
  for (const side of [input, { ...input, hero: input.villain, villain: input.hero }]) {
    let last: Progress | null = null
    for (const progress of simulate(side, CURVE_SAMPLES, 0)) {
      last = progress
      yield null
    }
    if (!last) return
    sides.push({ hands: last.showdown.hands(), exact: last.exact })
  }
  const [hero, villain] = sides
  yield { hero: hero.hands, villain: villain.hands, exact: hero.exact && villain.exact, done: true }
}

/** Как следующая карта меняет эквити hero. */
export interface NextCardsResult {
  /** Среднее по всем картам, то есть эквити сейчас. */
  equity: number
  cards: { card: Card; equity: number }[]
  done: boolean
}

/** Работает на флопе и тёрне; на других улицах и для несовместимых рук отдаёт null. */
export function* nextCardSteps(input: EquityInput): Generator<NextCardsResult | null, void> {
  if (input.board.length !== 3 && input.board.length !== 4) {
    yield null
    return
  }
  const cards: NextCardsResult['cards'] = []
  const all = { won: 0, total: 0 }
  for (let card = 0; card < DECK_SIZE; card++) {
    if (input.board.includes(card) || input.dead.includes(card)) continue
    let last: Progress | null = null
    for (const progress of simulate({ ...input, board: [...input.board, card] })) {
      last = progress
      yield null
    }
    // Карта может быть невозможна: например, она у меня в руке.
    if (!last) continue
    const { win, tie, total } = last.showdown.sums()
    cards.push({ card, equity: (win + tie / 2) / total })
    all.won += win + tie / 2
    all.total += total
  }
  yield all.total > 0 ? { equity: all.won / all.total, cards, done: true } : null
}

/** Последнее значение генератора — итог; без передышек, удобно для тестов. */
export function finish<T>(steps: Generator<T | null, void>): T | null {
  let last: T | null = null
  for (const step of steps) last = step
  return last
}

export const computeEquity = (input: EquityInput): EquityResult | null => finish(equitySteps(input))
