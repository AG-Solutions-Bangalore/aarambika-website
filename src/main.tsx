import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'lenis/dist/lenis.css'
import './index.css'
import App from './App'

// The home hero runs its own staged reveal; skip the cross-page transition when
// arriving there so the two never overlap.
window.addEventListener('pagereveal', event => {
  if (location.pathname === '/' && event.viewTransition) event.viewTransition.skipTransition()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
