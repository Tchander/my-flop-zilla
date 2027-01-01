import { useEffect, useMemo, useRef, useState } from 'react'
import { COMBO_HI, COMBO_LO, RANKS, SUIT_SYMBOLS, rankOf, suitOf, type Card } from '../../core/cards.ts'
import { FOLD, actionNames, actionRanges, openingRange, splitOf, spotOf, type Chart } from '../../core/chart.ts'
import { CELL_COMBOS, CELL_NAMES, COMBO_CELL } from '../../core/range.ts'
import {
  cellWeights,
  handOf,
  isWeak,
  judge,
  pickCombo,
  updateRecord,
  type HandRecord,
  type Verdict
} from '../../core/trainer.ts'
import { ChartMatrix, describeSplit } from './ChartMatrix.tsx'
import { percent, share } from './format.ts'
import { useStoredList } from './useStoredList.ts'

const SOURCE = {
  what: 'результаты тренировок',
  load: () => window.desktop.loadRecords(),
  save: (items: HandRecord[]) => window.desktop.saveRecords(items)
}
const SUIT_CLASS = ['clubs', 'diamonds', 'hearts', 'spades']
/** Столько последних рук не повторяем. */
const REMEMBER = 4
/** Пауза перед следующей рукой после верного ответа, мс. */
const PAUSE = 900
const WEAK_LISTED = 10

interface Question {
  chartId: string
  combo: number
}
interface Answer {
  action: number
  verdict: Verdict
}

interface Props {
  charts: Chart[] | null
  /** Открыт ли экран: клавиши и автопереход работают только на нём. */
  active: boolean
}

export function Trainer({ charts, active }: Props): React.JSX.Element {
  const stored = useStoredList(SOURCE)
  /** Результаты меняются сразу, не дожидаясь записи в файл. */
  const [ownRecords, setRecords] = useState<HandRecord[] | null>(null)
  const records = useMemo(() => ownRecords ?? stored.list ?? [], [ownRecords, stored.list])
  const [failure, setFailure] = useState<string | null>(null)
  const [excluded, setExcluded] = useState<readonly string[]>([])
  const [question, setQuestion] = useState<Question | null>(null)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [session, setSession] = useState({ asked: 0, right: 0 })
  const recent = useRef<Question[]>([])

  // В пустом чарте любой ответ — пас, спрашивать там нечего.
  const ready = useMemo(
    () =>
      (charts ?? []).filter(
        (chart) =>
          chart.actions.some((text) => text !== '') &&
          (openingRange(chart, charts ?? [])?.some((weight) => weight > 0) ?? true)
      ),
    [charts]
  )
  const pool = ready.filter(({ id }) => !excluded.includes(id))
  const chart = ready.find(({ id }) => id === question?.chartId) ?? null
  const ranges = useMemo(() => (chart ? actionRanges(chart) : []), [chart])
  const choices = chart ? [...actionNames(chart), FOLD] : []

  const ask = (): void => {
    setAnswer(null)
    if (pool.length === 0) {
      setQuestion(null)
      return
    }
    const next = pool[Math.floor(Math.random() * pool.length)]
    const opening = openingRange(next, charts ?? [])
    const weights = cellWeights(
      actionRanges(next),
      records.filter((record) => record.chart === next.id),
      opening
    )
    const skip = recent.current.filter(({ chartId }) => chartId === next.id).map(({ combo }) => COMBO_CELL[combo])
    const asked = { chartId: next.id, combo: pickCombo(weights, skip, opening) }
    recent.current = [asked, ...recent.current].slice(0, REMEMBER)
    setQuestion(asked)
  }

  const reply = (action: number): void => {
    if (!question || !chart || answer || action >= choices.length) return
    const verdict = judge(splitOf(ranges, question.combo), action)
    setAnswer({ action, verdict })
    setSession(({ asked, right }) => ({ asked: asked + 1, right: right + (verdict === 'wrong' ? 0 : 1) }))
    const known = new Set((charts ?? []).map(({ id }) => id))
    const next = updateRecord(records, chart.id, handOf(question.combo), verdict !== 'wrong').filter((record) =>
      known.has(record.chart)
    )
    setRecords(next)
    void stored.save(next).then(setFailure)
  }

  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.altKey || event.metaKey) return
      if (/^[1-9]$/.test(event.key)) reply(Number(event.key) - 1)
      else if ((event.key === ' ' || event.key === 'Enter') && (answer || !question)) {
        event.preventDefault()
        ask()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const isRight = answer?.verdict === 'right'
  const askRef = useRef(ask)
  useEffect(() => {
    askRef.current = ask
  })
  useEffect(() => {
    if (!active || !isRight) return
    const timer = setTimeout(() => askRef.current(), PAUSE)
    return () => clearTimeout(timer)
  }, [active, isRight])

  const weak = records
    .filter(isWeak)
    .flatMap((record) => {
      const owner = ready.find(({ id }) => id === record.chart)
      return owner ? [{ ...record, owner }] : []
    })
    .sort((a, b) => b.wrong - a.wrong || a.right - b.right)

  return (
    <main className="layout trainer">
      <section className="panel chart-list">
        <header className="panel-head">
          <h2>Что тренируем</h2>
          <button
            className="quiet"
            disabled={ready.length === 0}
            onClick={() => setExcluded(excluded.length > 0 ? [] : ready.map(({ id }) => id))}
          >
            {excluded.length > 0 ? 'Отметить все' : 'Снять все'}
          </button>
        </header>
        {ready.length === 0 && charts && <p className="muted">Сначала создай чарт на вкладке «Чарты».</p>}
        <ul>
          {ready.map(({ id, name }) => {
            const own = records.filter((record) => record.chart === id)
            const right = own.reduce((sum, record) => sum + record.right, 0)
            const total = right + own.reduce((sum, record) => sum + record.wrong, 0)
            return (
              <li key={id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!excluded.includes(id)}
                    onChange={() =>
                      setExcluded(excluded.includes(id) ? excluded.filter((x) => x !== id) : [...excluded, id])
                    }
                  />
                  <span>{name}</span>
                  <span className="muted small">{total > 0 ? percent(share(right, total)) : '—'}</span>
                </label>
              </li>
            )
          })}
        </ul>
        <p className="muted small">Процент — верные ответы за всё время.</p>
      </section>

      <section className="panel drill">
        {question && chart ? (
          <>
            <p className="muted">{spotOf(chart.spot).hint}</p>
            <h2>{chart.name}</h2>
            <div className="drill-hand" aria-label={`Рука ${handOf(question.combo)}`}>
              {[COMBO_HI[question.combo], COMBO_LO[question.combo]].map((card) => (
                <DrillCard key={card} card={card} />
              ))}
            </div>
            <div className="drill-choices">
              {choices.map((name, i) => {
                const share = answer ? splitOf(ranges, question.combo)[i] : 0
                return (
                  <button
                    key={name}
                    className={`${answer && share > 0 ? 'correct' : ''}${answer?.action === i && answer.verdict === 'wrong' ? 'mistake' : ''}`}
                    disabled={answer !== null}
                    onClick={() => reply(i)}
                  >
                    <i className={`swatch ${i < choices.length - 1 ? `group-${i}` : 'rest'}`} />
                    {name} <kbd>{i + 1}</kbd>
                  </button>
                )
              })}
            </div>
            <div className={`drill-result ${answer?.verdict ?? ''}`} role="status">
              {answer && (
                <>
                  <strong>
                    {answer.verdict === 'right' ? 'Верно' : answer.verdict === 'mixed' ? 'Можно, но чаще иначе' : 'Ошибка'}
                  </strong>
                  <span>
                    {handOf(question.combo)} по чарту: {describeSplit(actionNames(chart), ranges, question.combo)}
                  </span>
                  <button className="primary" onClick={ask}>
                    Дальше <kbd>пробел</kbd>
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="drill-start">
            <h2>Тренажёр префлопа</h2>
            <p className="muted">
              Тебе показывают спот и руку, ты выбираешь действие. Чаще попадаются руки на границе чарта и те, где ты
              ошибся. Отвечать можно клавишами 1, 2, 3.
            </p>
            <button className="primary" disabled={pool.length === 0} onClick={ask}>
              Начать
            </button>
          </div>
        )}
        <footer>
          За этот запуск: {session.asked > 0 ? `${session.right} из ${session.asked} верно` : 'ещё нет ответов'}
          {session.asked > 0 && `, ${percent(share(session.right, session.asked))}`}
        </footer>
      </section>

      <section className="panel chart-summary">
        {failure && <p className="error">{failure}</p>}
        {stored.problem && <p className="error">{stored.problem}</p>}
        {answer && question && chart ? (
          <>
            <header className="panel-head">
              <h2>{chart.name}</h2>
            </header>
            <ChartMatrix
              names={actionNames(chart)}
              ranges={ranges}
              opening={openingRange(chart, charts ?? [])}
              focus={COMBO_CELL[question.combo]}
            />
          </>
        ) : (
          <>
            <header className="panel-head">
              <h2>Слабые места</h2>
            </header>
            {weak.length === 0 ? (
              <p className="muted">Здесь появятся руки, в которых ты ошибся. Три верных ответа подряд убирают руку.</p>
            ) : (
              <ul className="weak">
                {weak.slice(0, WEAK_LISTED).map(({ owner, hand, right, wrong }) => (
                  <li key={owner.id + hand}>
                    <strong>{hand}</strong> <span className="muted">{owner.name}</span>
                    <br />
                    <span className="small">
                      {describeSplit(actionNames(owner), actionRanges(owner), CELL_COMBOS[CELL_NAMES.indexOf(hand)][0])}
                    </span>{' '}
                    <span className="muted small">
                      · ошибок {wrong} из {right + wrong}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {weak.length > WEAK_LISTED && <p className="muted small">и ещё {weak.length - WEAK_LISTED}</p>}
          </>
        )}
      </section>
    </main>
  )
}

function DrillCard({ card }: { card: Card }): React.JSX.Element {
  return (
    <span className={`drill-card ${SUIT_CLASS[suitOf(card)]}`}>
      <span>{RANKS[rankOf(card)]}</span>
      <span>{SUIT_SYMBOLS[suitOf(card)]}</span>
    </span>
  )
}
