import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { LoadResult, SavedRange } from '../shared/api.ts'

const isSavedRange = (item: unknown): item is SavedRange =>
  typeof item === 'object' &&
  item !== null &&
  typeof (item as SavedRange).name === 'string' &&
  typeof (item as SavedRange).range === 'string'

/** Хранит диапазоны в одном читаемом JSON-файле. */
export class RangeStore {
  private queue: Promise<void> = Promise.resolve()

  constructor(readonly file: string) {}

  async load(): Promise<LoadResult> {
    let text: string
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ranges: [], warning: null }
      throw error
    }
    try {
      const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
      if (!Array.isArray(data) || !data.every(isSavedRange)) throw new Error('неверная структура')
      return { ranges: data.map(({ name, range }) => ({ name, range })), warning: null }
    } catch {
      // Испорченный файл откладываем в сторону, чтобы следующее сохранение его не затёрло.
      const backup = this.file.replace(/\.json$/, '') + `.damaged-${Date.now()}.json`
      await rename(this.file, backup)
      return { ranges: [], warning: `Файл диапазонов повреждён и сохранён как ${backup}` }
    }
  }

  /** Записи идут по очереди и через временный файл, чтобы сбой не оставил половину данных. */
  save(ranges: SavedRange[]): Promise<void> {
    if (!Array.isArray(ranges) || !ranges.every(isSavedRange)) {
      return Promise.reject(new Error('Неверный список диапазонов'))
    }
    const write = async (): Promise<void> => {
      await mkdir(dirname(this.file), { recursive: true })
      const temp = join(dirname(this.file), 'ranges.tmp')
      await writeFile(temp, JSON.stringify(ranges, null, 2), 'utf8')
      await rename(temp, this.file)
    }
    const result = this.queue.then(write)
    this.queue = result.catch(() => {})
    return result
  }
}
