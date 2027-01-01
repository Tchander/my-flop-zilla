import { useEffect, useState } from 'react'
import type { Loaded } from '../../shared/api.ts'
import { messageOf } from './format.ts'

export interface StoredList<T> {
  /** null — файл ещё не прочитан или не читается; менять список в этом состоянии нельзя. */
  list: T[] | null
  problem: string | null
  /** Записывает новый список в файл; отдаёт текст ошибки или null. */
  save: (next: T[]) => Promise<string | null>
}

/** Список из файла. `source` должен быть одним и тем же объектом при каждом вызове. */
export function useStoredList<T>(source: {
  what: string
  load: () => Promise<Loaded<T>>
  save: (items: T[]) => Promise<void>
}): StoredList<T> {
  const [list, setList] = useState<T[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    source.load().then(
      ({ items, warning }) => {
        setList(items)
        setProblem(warning)
      },
      (error) => setProblem(`Не удалось прочитать ${source.what}: ${messageOf(error)}`)
    )
  }, [source])

  const save = async (next: T[]): Promise<string | null> => {
    try {
      await source.save(next)
      setList(next)
      setProblem(null)
      return null
    } catch (error) {
      return `Не удалось сохранить: ${messageOf(error)}`
    }
  }
  return { list, problem, save }
}
