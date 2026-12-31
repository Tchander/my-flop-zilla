import { useMemo, useState } from 'react'
import { COMBO_HI, COMBO_LO, cardLabel } from '../../core/cards.ts'
import type { EquityInput, HandEquity } from '../../core/equity.ts'
import { percent } from './format.ts'
import { useJobs } from './useJobs.ts'

const WIDTH = 396
const HEIGHT = 270
const PLOT = { left: 36, right: 8, top: 8, bottom: 24 }
const TICKS = [0, 25, 50, 75, 100]
const TABLE_AT = [10, 25, 50, 75, 90]

const x = (at: number): number => PLOT.left + at * (WIDTH - PLOT.left - PLOT.right)
const y = (equity: number): number => PLOT.top + (1 - equity) * (HEIGHT - PLOT.top - PLOT.bottom)

/** Руки от сильнейшей к слабейшей, `until` — какая доля диапазона набрана вместе с этой рукой. */
type Curve = (HandEquity & { until: number })[]

function toCurve(hands: HandEquity[]): Curve {
  const total = hands.reduce((sum, hand) => sum + hand.weight, 0)
  let taken = 0
  return hands.map((hand) => ({ ...hand, until: (taken += hand.weight) / total }))
}
const handAt = (curve: Curve, at: number): Curve[number] =>
  curve.find(({ until }) => until >= at - 1e-9) ?? curve[curve.length - 1]
const path = (curve: Curve): string => {
  let from = 0
  return curve
    .map(({ equity, until }, i) => {
      const step = `${i === 0 ? 'M' : 'L'}${x(from).toFixed(1)} ${y(equity).toFixed(1)}H${x(until).toFixed(1)}`
      from = until
      return step
    })
    .join('')
}
const handName = (combo: number): string => cardLabel(COMBO_HI[combo]) + cardLabel(COMBO_LO[combo])

/** Обе стороны: по горизонтали диапазон от сильнейших рук к слабейшим, по вертикали эквити руки. */
export function EquityGraph({ input }: { input: EquityInput }): React.JSX.Element {
  const inputs = useMemo(() => [input], [input])
  const { replies, stale, failure } = useJobs('curve', inputs)
  /** Положение указателя, от 0 до 1. Значения под ним видны в легенде, чтобы не закрывать линии. */
  const [at, setAt] = useState<number | null>(null)
  const result = replies[0]?.result
  const curves = useMemo(
    () =>
      result && [
        { name: 'Я', kind: 'me', curve: toCurve(result.hero) },
        { name: 'Оппонент', kind: 'them', curve: toCurve(result.villain) }
      ],
    [result]
  )

  if (failure) return <p className="error">Расчёт не работает: {failure}</p>
  if (!curves) return <p className="muted">{replies[0]?.done ? 'Нет совместимых рук.' : 'Считаю…'}</p>

  return (
    <div className={stale ? 'graph pending' : 'graph'}>
      <div className="keys">
        {curves.map(({ name, kind, curve }) => {
          const hand = at === null ? null : handAt(curve, at)
          return (
            <span key={kind}>
              <i className={`line-key ${kind}`} />
              {name}
              {hand && (
                <>
                  {' '}
                  <strong>{percent(hand.equity * 100)}</strong> {handName(hand.combo)}
                </>
              )}
            </span>
          )
        })}
        <span className="muted at">{at === null ? 'наведи на график' : `топ ${Math.round(at * 100)}%`}</span>
      </div>
      <div className="plot">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          tabIndex={0}
          role="img"
          aria-label="График эквити рук обеих сторон. Стрелки влево и вправо двигают указатель."
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            const inside = ((event.clientX - box.left) / box.width) * WIDTH
            setAt(Math.min(1, Math.max(0, (inside - PLOT.left) / (WIDTH - PLOT.left - PLOT.right))))
          }}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(event) => {
            const step = { ArrowLeft: -0.01, ArrowRight: 0.01 }[event.key]
            if (!step) return
            event.preventDefault()
            setAt((previous) => Math.min(1, Math.max(0, (previous ?? 0) + step)))
          }}
        >
          {TICKS.map((tick) => (
            <g key={tick}>
              <line className="grid" x1={x(0)} x2={x(1)} y1={y(tick / 100)} y2={y(tick / 100)} />
              <text x={PLOT.left - 6} y={y(tick / 100) + 4} textAnchor="end">
                {tick}%
              </text>
              <text x={x(tick / 100)} y={HEIGHT - 6} textAnchor={tick === 0 ? 'start' : tick === 100 ? 'end' : 'middle'}>
                {tick}%
              </text>
            </g>
          ))}
          {curves.map(({ kind, curve }) => (
            <path key={kind} className={`curve ${kind}`} d={path(curve)} />
          ))}
          {at !== null && (
            <>
              <line className="crosshair" x1={x(at)} x2={x(at)} y1={y(1)} y2={y(0)} />
              {curves.map(({ kind, curve }) => (
                <circle key={kind} className={`dot ${kind}`} cx={x(at)} cy={y(handAt(curve, at).equity)} r={4} />
              ))}
            </>
          )}
        </svg>
      </div>
      <p className="muted small">
        По горизонтали диапазон от сильнейших рук к слабейшим, по вертикали эквити руки против диапазона другой
        стороны{result?.exact ? '' : ' (оценка по случайным доскам)'}.
      </p>
      <table className="legend">
        <thead>
          <tr>
            <th>Граница</th>
            {curves.map(({ name, kind }) => (
              <th key={kind}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TABLE_AT.map((mark) => (
            <tr key={mark}>
              <td>Топ {mark}%</td>
              {curves.map(({ kind, curve }) => (
                <td key={kind}>{percent(handAt(curve, mark / 100).equity * 100)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
