/**
 * Строит src/core/ranking.ts: 169 стартовых рук по убыванию эквити против трёх случайных рук.
 * Три соперника, а не один, — чтобы одномастные и связанные руки ценились ближе к реальной игре.
 * Запуск: npm run ranking [выборок на руку]
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { evaluateMasks } from '../src/core/evaluator.ts'

const SAMPLES = Number(process.argv[2] ?? 600_000)
const OPPONENTS = 3
const RANKS = '23456789TJQKA'

// xorshift32 с постоянным зерном: повторный запуск даёт тот же список.
let state = 0x9e3779b9
function randomBelow(n: number): number {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return Math.floor(((state >>> 0) / 4294967296) * n)
}

const deck = new Uint8Array(50)
const m = new Int32Array(4)

function strength(boardMasks: Int32Array, a: number, b: number): number {
  m.set(boardMasks)
  m[a & 3] |= 1 << (a >> 2)
  m[b & 3] |= 1 << (b >> 2)
  return evaluateMasks(m[0], m[1], m[2], m[3])
}

function equity(a: number, b: number): number {
  let size = 0
  for (let card = 0; card < 52; card++) if (card !== a && card !== b) deck[size++] = card
  const needed = 5 + OPPONENTS * 2
  const board = new Int32Array(4)
  let share = 0
  for (let n = 0; n < SAMPLES; n++) {
    for (let i = 0; i < needed; i++) {
      const j = i + randomBelow(50 - i)
      const t = deck[i]
      deck[i] = deck[j]
      deck[j] = t
    }
    board.fill(0)
    for (let i = 0; i < 5; i++) board[deck[i] & 3] |= 1 << (deck[i] >> 2)
    const hero = strength(board, a, b)
    let ties = 1
    for (let k = 0; k < OPPONENTS; k++) {
      const villain = strength(board, deck[5 + 2 * k], deck[6 + 2 * k])
      if (villain > hero) {
        ties = 0
        break
      }
      if (villain === hero) ties++
    }
    if (ties) share += 1 / ties
  }
  return share / SAMPLES
}

const hands: { name: string; equity: number }[] = []
for (let hi = 12; hi >= 0; hi--) {
  for (let lo = hi; lo >= 0; lo--) {
    const name = RANKS[hi] + RANKS[lo]
    if (hi === lo) hands.push({ name, equity: equity(hi * 4, lo * 4 + 1) })
    else {
      hands.push({ name: `${name}s`, equity: equity(hi * 4, lo * 4) })
      hands.push({ name: `${name}o`, equity: equity(hi * 4, lo * 4 + 1) })
    }
  }
}
hands.sort((x, y) => y.equity - x.equity)

const lines: string[] = []
for (let i = 0; i < hands.length; i += 13) {
  lines.push('  ' + hands.slice(i, i + 13).map((h) => `'${h.name}'`).join(', '))
}
const file = fileURLToPath(new URL('../src/core/ranking.ts', import.meta.url))
writeFileSync(
  file,
  `// Создано скриптом scripts/build-ranking.ts, вручную не править.
// Руки по убыванию эквити против ${OPPONENTS} случайных рук, ${SAMPLES} раздач на руку.
export const HAND_RANKING: readonly string[] = [
${lines.join(',\n')}
]
`
)
console.log(hands.slice(0, 12).map((h) => `${h.name} ${(h.equity * 100).toFixed(1)}`).join('  '))
console.log(hands.slice(-5).map((h) => `${h.name} ${(h.equity * 100).toFixed(1)}`).join('  '))
