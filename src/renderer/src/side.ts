import type { Filters, StreetResult } from '../../core/analysis.ts'
import type { Range } from '../../core/range.ts'

export type Side = 'villain' | 'hero'

/** Что пользователь задал для одной стороны. */
export interface Player {
  range: Range
  filters: Filters
}

/** Что из этого посчитано с учётом известных карт. */
export interface PlayerView {
  live: Range
  streets: StreetResult[]
}
