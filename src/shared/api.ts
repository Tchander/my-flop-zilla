import type { CustomCategory } from '../core/custom.ts'

/** Сохранённый диапазон: имя и текстовая запись, понятная parseRange. */
export interface SavedRange {
  name: string
  range: string
}

export function readSavedRange(item: unknown): SavedRange | null {
  if (typeof item !== 'object' || item === null) return null
  const { name, range } = item as Record<string, unknown>
  return typeof name === 'string' && typeof range === 'string' ? { name, range } : null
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
  openDataFolder(): Promise<void>
}
