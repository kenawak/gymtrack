import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { initTelegram } from './lib/tg'
import './styles.css'

registerSW({ immediate: true })

// In Telegram, wait for the SDK so the first paint already has the right colors and safe areas.
await initTelegram()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
