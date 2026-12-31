import { equitySteps, type EquityInput, type EquityResult } from '../../core/equity.ts'

export interface EquityRequest {
  id: number
  inputs: EquityInput[]
}
export interface EquityReply {
  id: number
  index: number
  /** null — руки сторон несовместимы, считать нечего. */
  result: EquityResult | null
  done: boolean
}

const reply = (message: EquityReply): void => self.postMessage(message)

/** Даёт потоку принять новое сообщение; setTimeout здесь добавлял бы по 4 мс на каждый шаг. */
const channel = new MessageChannel()
const pause = (): Promise<void> =>
  new Promise((resolve) => {
    channel.port1.onmessage = () => resolve()
    channel.port2.postMessage(null)
  })

let latest = 0
self.onmessage = (event: MessageEvent<EquityRequest>) => {
  latest = event.data.id
  void run(event.data)
}

async function run({ id, inputs }: EquityRequest): Promise<void> {
  for (const [index, input] of inputs.entries()) {
    let last: EquityResult | null = null
    let reported = 0
    for (const step of equitySteps(input)) {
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
