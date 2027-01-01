import type { Chart } from '../core/chart.ts'
import type { CustomCategory } from '../core/custom.ts'
import type { HandRecord } from '../core/trainer.ts'

/** Чей диапазон: мой или оппонентов. */
export type Owner = 'hero' | 'villain'

/** Сохранённый диапазон: имя, чей он и текстовая запись, понятная parseRange. */
export interface SavedRange {
  name: string
  owner: Owner
  range: string
}

export function readSavedRange(item: unknown): SavedRange | null {
  if (typeof item !== 'object' || item === null) return null
  const { name, owner, range } = item as Record<string, unknown>
  if (typeof name !== 'string' || typeof range !== 'string') return null
  // До версии 0.5.0 групп не было; такие диапазоны считаются моими.
  return { name, owner: owner === 'villain' ? 'villain' : 'hero', range }
}

export interface Loaded<T> {
  items: T[]
  /** Предупреждение для пользователя, если файл не удалось прочитать. */
  warning: string | null
}

/** Что оболочка предоставляет интерфейсу (см. src/preload). */
export interface DesktopApi {
  loadRanges(): Promise<Loaded<SavedRange>>
  saveRanges(ranges: SavedRange[]): Promise<void>
  loadCategories(): Promise<Loaded<CustomCategory>>
  saveCategories(categories: CustomCategory[]): Promise<void>
  loadCharts(): Promise<Loaded<Chart>>
  saveCharts(charts: Chart[]): Promise<void>
  loadRecords(): Promise<Loaded<HandRecord>>
  saveRecords(records: HandRecord[]): Promise<void>
  openDataFolder(): Promise<void>
}
