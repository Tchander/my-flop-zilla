import { useEffect, useRef, useState } from 'react'
import type { EquityInput } from '../../core/equity.ts'
import type { EquityReply, EquityRequest } from './equity.worker.ts'

export interface EquityState {
  /** Ответы по порядку запросов; undefined — ещё не посчитан. */
  replies: (EquityReply | undefined)[]
  /** Числа относятся к прошлому запросу, новый ещё считается. */
  stale: boolean
  failure: string | null
}

/** Считает эквити в отдельном потоке. `inputs` должен меняться только вместе с данными. */
export function useEquity(inputs: EquityInput[]): EquityState {
  const worker = useRef<Worker | null>(null)
  const request = useRef(0)
  const [answer, setAnswer] = useState<{ inputs: EquityInput[]; replies: EquityState['replies'] }>({
    inputs: [],
    replies: []
  })
  const [failure, setFailure] = useState<string | null>(null)
  const current = useRef(inputs)

  useEffect(() => {
    const created = new Worker(new URL('./equity.worker.ts', import.meta.url), { type: 'module' })
    created.onmessage = ({ data }: MessageEvent<EquityReply>) => {
      if (data.id !== request.current) return
      const asked = current.current
      setAnswer((previous) => {
        const replies = previous.inputs === asked ? previous.replies.slice() : []
        replies[data.index] = data
        return { inputs: asked, replies }
      })
    }
    created.onerror = (event) => setFailure(event.message || 'поток расчёта не запустился')
    worker.current = created
    return () => created.terminate()
  }, [])

  useEffect(() => {
    current.current = inputs
    const id = ++request.current
    // Короткая задержка, чтобы не считать каждый шаг протяжки по матрице.
    const timer = setTimeout(() => {
      worker.current?.postMessage({ id, inputs } satisfies EquityRequest)
    }, 60)
    return () => clearTimeout(timer)
  }, [inputs])

  return { replies: answer.replies, stale: answer.inputs !== inputs, failure }
}
