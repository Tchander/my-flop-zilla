import {
  curveSteps,
  equitySteps,
  nextCardSteps,
  type CurveResult,
  type EquityInput,
  type EquityResult,
  type NextCardsResult
} from '../../core/equity.ts'

/** Виды расчётов и их результаты. */
export interface Results {
  equity: EquityResult
  curve: CurveResult
  next: NextCardsResult
}
export type JobKind = keyof Results

export interface JobRequest {
  id: number
  kind: JobKind
  inputs: EquityInput[]
}
export interface JobReply<K extends JobKind = JobKind> {
  id: number
  index: number
  /** null — руки сторон несовместимы, считать нечего. */
  result: Results[K] | null
  done: boolean
}

const STEPS: { [K in JobKind]: (input: EquityInput) => Generator<Results[K] | null, void> } = {
  equity: equitySteps,
  curve: curveSteps,
  next: nextCardSteps
}

const reply = (message: JobReply): void => self.postMessage(message)

/** Даёт потоку принять новое сообщение; setTimeout здесь добавлял бы по 4 мс на каждый шаг. */
const channel = new MessageChannel()
const pause = (): Promise<void> =>
  new Promise((resolve) => {
    channel.port1.onmessage = () => resolve()
    channel.port2.postMessage(null)
  })

let latest = 0
self.onmessage = (event: MessageEvent<JobRequest>) => {
  latest = event.data.id
  void run(event.data)
}

async function run({ id, kind, inputs }: JobRequest): Promise<void> {
  for (const [index, input] of inputs.entries()) {
    let last: Results[JobKind] | null = null
    let reported = 0
    for (const step of STEPS[kind](input)) {
      last = step
      if (step && !step.done && performance.now() - reported > 150) {
        reported = performance.now()
        reply({ id, index, result: step, done: false })
      }
      await pause()
      // Пришёл новый запрос: этот больше никому не нужен.
      if (latest !== id) return
    }
    reply({ id, index, result: last, done: true })
  }
}
