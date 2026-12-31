import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Loaded } from '../shared/api.ts'

/** Хранит список в одном читаемом JSON-файле. */
export class ListStore<T> {
  private queue: Promise<void> = Promise.resolve()

  /** `read` проверяет запись и отдаёт её чистую копию или null, если запись не подходит. */
  constructor(
    readonly file: string,
    private readonly read: (item: unknown) => T | null
  ) {}

  private parse(data: unknown): T[] {
    if (!Array.isArray(data)) throw new Error('Ожидался список')
    return data.map((item) => {
      const clean = this.read(item)
      if (clean === null) throw new Error('Неверная запись в списке')
      return clean
    })
  }

  async load(): Promise<Loaded<T>> {
    let text: string
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { items: [], warning: null }
      throw error
    }
    try {
      return { items: this.parse(JSON.parse(text.replace(/^\uFEFF/, ''))), warning: null }
    } catch {
      // Испорченный файл откладываем в сторону, чтобы следующее сохранение его не затёрло.
      const backup = this.file.replace(/\.json$/, '') + `.damaged-${Date.now()}.json`
      await rename(this.file, backup)
      return { items: [], warning: `Файл повреждён и сохранён как ${backup}` }
    }
  }

  /** Записи идут по очереди и через временный файл, чтобы сбой не оставил половину данных. */
  async save(data: unknown): Promise<void> {
    const items = this.parse(data)
    const write = async (): Promise<void> => {
      await mkdir(dirname(this.file), { recursive: true })
      const temp = `${this.file}.tmp`
      await writeFile(temp, JSON.stringify(items, null, 2), 'utf8')
      await rename(temp, this.file)
    }
    const result = this.queue.then(write)
    this.queue = result.catch(() => {})
    return result
  }
}
