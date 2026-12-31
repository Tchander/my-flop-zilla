import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { DesktopApi } from '../../shared/api.ts'
import { App } from './App.tsx'
import './styles.css'

declare global {
  interface Window {
    desktop: DesktopApi
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
