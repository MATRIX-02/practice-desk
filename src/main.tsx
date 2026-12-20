import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { registerServiceWorker } from './pwa/pwa'

registerServiceWorker()

// Development only: ?today=YYYY-MM-DD pins the app's "today" for demos and tests (per browser tab).
if (import.meta.env.DEV) {
  const pin = new URLSearchParams(location.search).get('today')
  if (pin && /^\d{4}-\d{2}-\d{2}$/.test(pin)) sessionStorage.setItem('pd:pinned-today', pin)
  if (pin === 'clear') sessionStorage.removeItem('pd:pinned-today')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
