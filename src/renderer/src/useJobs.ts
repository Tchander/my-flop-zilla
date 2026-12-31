import { useEffect, useRef, useState } from 'react'
import type { EquityInput } from '../../core/equity.ts'
import type { JobKind, JobReply, JobRequest } from './jobs.worker.ts'

export interface JobsState<K extends JobKind> {
  /** Ответы по порядку запросов; undefined — ещё не посчитан. */
  replies: (JobReply<K> | undefined)[]
  /** Числа относятся к прошлому запросу, новый ещё считается. */
  stale: boolean
  failure: string | null
}

/** Считает в отдельном потоке. `inputs` должен меняться только вместе с данными, `kind` — никогда. */
export function useJobs<K extends JobKind>(kind: K, inputs: EquityInput[]): JobsState<K> {
  const worker = useRef<Worker | null>(null)
  const request = useRef(0)
  const [answer, setAnswer] = useState<{ inputs: EquityInput[]; replies: JobsState<K>['replies'] }>({
    inputs: [],
    replies: []
  })
  const [failure, setFailure] = useState<string | null>(null)
  const current = useRef(inputs)

  useEffect(() => {
    const created = new Worker(new URL('./jobs.worker.ts', import.meta.url), { type: 'module' })
    created.onmessage = ({ data }: MessageEvent<JobReply<K>>) => {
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
      worker.current?.postMessage({ id, kind, inputs } satisfies JobRequest)
    }, 60)
    return () => clearTimeout(timer)
  }, [kind, inputs])

  return { replies: answer.replies, stale: answer.inputs !== inputs, failure }
}
