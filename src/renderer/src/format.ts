const one = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const upToOne = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

export const share = (part: number, whole: number): number => (whole > 0 ? (part / whole) * 100 : 0)
export const percent = (value: number): string => `${one.format(value)}%`
export const combos = (value: number): string => upToOne.format(value)

/** Изменение в процентных пунктах со знаком: "+4,2" или "−1,0". */
export const signed = (value: number): string => `${value < 0 ? '−' : '+'}${one.format(Math.abs(value))}`

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))
