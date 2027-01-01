import { useState } from 'react'

interface Props {
  title: string
  note: React.ReactNode
  children: React.ReactNode
}

/** Сворачиваемый список; помнит своё состояние между запусками. */
export function Fold({ title, note, children }: Props): React.JSX.Element {
  const key = `fold:${title}`
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== 'closed')
  return (
    <details
      open={open}
      aria-label={title}
      onToggle={(event) => {
        const next = event.currentTarget.open
        setOpen(next)
        localStorage.setItem(key, next ? 'open' : 'closed')
      }}
    >
      <summary>
        {title} <span className="muted">{note}</span>
      </summary>
      {children}
    </details>
  )
}
