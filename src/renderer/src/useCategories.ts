import { useEffect, useMemo, useState } from 'react'
import { compileCategory, type CompiledCategory, type CustomCategory } from '../../core/custom.ts'
import { messageOf } from './format.ts'

export interface Categories {
  /** null — файл ещё не прочитан или не читается; менять список в этом состоянии нельзя. */
  list: CustomCategory[] | null
  compiled: CompiledCategory[]
  problem: string | null
  /** Записывает новый список в файл; отдаёт текст ошибки или null. */
  save: (next: CustomCategory[]) => Promise<string | null>
}

export function useCategories(): Categories {
  const [list, setList] = useState<CustomCategory[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const compiled = useMemo(() => (list ?? []).map(compileCategory), [list])

  useEffect(() => {
    window.desktop.loadCategories().then(
      ({ items, warning }) => {
        setList(items)
        setProblem(warning)
      },
      (error) => setProblem(`Не удалось прочитать свои категории: ${messageOf(error)}`)
    )
  }, [])

  const save = async (next: CustomCategory[]): Promise<string | null> => {
    try {
      await window.desktop.saveCategories(next)
      setList(next)
      setProblem(null)
      return null
    } catch (error) {
      return `Не удалось сохранить: ${messageOf(error)}`
    }
  }
  return { list, compiled, problem, save }
}
