import { useState } from 'react'
import type { Chart } from '../../core/chart.ts'
import { Analysis } from './Analysis.tsx'
import { ChartsScreen } from './ChartsScreen.tsx'
import { Trainer } from './Trainer.tsx'
import { useStoredList } from './useStoredList.ts'

const SCREENS = [
  { id: 'analysis', title: 'Разбор' },
  { id: 'charts', title: 'Чарты' },
  { id: 'trainer', title: 'Тренажёр' }
] as const
type Screen = (typeof SCREENS)[number]['id']

const CHARTS = {
  what: 'чарты',
  load: () => window.desktop.loadCharts(),
  save: (items: Chart[]) => window.desktop.saveCharts(items)
}

export function App(): React.JSX.Element {
  const [screen, setScreen] = useState<Screen>('analysis')
  const charts = useStoredList(CHARTS)

  return (
    <>
      {/* Полоса заменяет заголовок окна: за пустое место его можно перетаскивать. */}
      <nav className="titlebar">
        {SCREENS.map(({ id, title }) => (
          <button key={id} aria-current={screen === id ? 'page' : undefined} onClick={() => setScreen(id)}>
            {title}
          </button>
        ))}
      </nav>
      {/* Экраны не размонтируются, чтобы при переключении ничего не терялось. */}
      <div hidden={screen !== 'analysis'}>
        <Analysis charts={charts.list ?? []} />
      </div>
      <div hidden={screen !== 'charts'}>
        <ChartsScreen stored={charts} />
      </div>
      <div hidden={screen !== 'trainer'}>
        <Trainer charts={charts.list} active={screen === 'trainer'} />
      </div>
    </>
  )
}
