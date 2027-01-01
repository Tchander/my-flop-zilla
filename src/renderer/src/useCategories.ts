import { useMemo } from 'react'
import { compileCategory, type CompiledCategory, type CustomCategory } from '../../core/custom.ts'
import { useStoredList, type StoredList } from './useStoredList.ts'

export interface Categories extends StoredList<CustomCategory> {
  compiled: CompiledCategory[]
}

const SOURCE = {
  what: 'свои категории',
  load: () => window.desktop.loadCategories(),
  save: (items: CustomCategory[]) => window.desktop.saveCategories(items)
}

export function useCategories(): Categories {
  const stored = useStoredList(SOURCE)
  const compiled = useMemo(() => (stored.list ?? []).map(compileCategory), [stored.list])
  return { ...stored, compiled }
}
