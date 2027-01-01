import { useEffect, useRef, type RefObject } from 'react'

/** Один цвет заливки клеток матрицы и сколько комбинаций он занимает в каждой. */
export interface Layer {
  name: string
  color: string
  cells: Float64Array
}

/** Заливает клетку снизу вверх слоями; выбранное, но не попавшее в слои, остаётся тусклым. */
export function cellBackground(layers: Layer[], cell: number, chosen: number, size: number): string {
  const stops: string[] = []
  let from = 0
  for (const { color, cells } of layers) {
    if (cells[cell] <= 0) continue
    const to = from + (cells[cell] / size) * 100
    stops.push(`${color} ${from}% ${to}%`)
    from = to
  }
  const top = Math.max(from, (chosen / size) * 100)
  return `linear-gradient(to top, ${[...stops, `var(--accent-dim) ${from}% ${top}%`, `var(--raised) ${top}%`].join(', ')})`
}

/** Вес, которым рисует мышь, пока зажата кнопка; null — не рисует. */
export function useBrush(): RefObject<number | null> {
  const brush = useRef<number | null>(null)
  useEffect(() => {
    const stop = (): void => void (brush.current = null)
    window.addEventListener('pointerup', stop)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('blur', stop)
    }
  }, [])
  return brush
}
