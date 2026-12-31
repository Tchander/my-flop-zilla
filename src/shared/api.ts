/** Сохранённый диапазон: имя и текстовая запись, понятная parseRange. */
export interface SavedRange {
  name: string
  range: string
}

export interface LoadResult {
  ranges: SavedRange[]
  /** Предупреждение для пользователя, если файл не удалось прочитать. */
  warning: string | null
}

/** Что оболочка предоставляет интерфейсу (см. src/preload). */
export interface DesktopApi {
  loadRanges(): Promise<LoadResult>
  saveRanges(ranges: SavedRange[]): Promise<void>
  openRangesFolder(): Promise<void>
}
