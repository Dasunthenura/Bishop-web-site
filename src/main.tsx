import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/noto-sans-sinhala/400.css'
import '@fontsource/noto-sans-sinhala/500.css'
import '@fontsource/noto-sans-sinhala/600.css'
import '@fontsource/noto-sans-sinhala/700.css'
import './index.css'
import './service-tracking.css'
import App from './App'
import { GamePackProvider } from './lib/game-pack'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GamePackProvider>
      <App />
    </GamePackProvider>
  </StrictMode>,
)
