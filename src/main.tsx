import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import { LandingPage } from './site/LandingPage'
import { recoverPreload } from './lib/recoverPreload'

window.addEventListener('vite:preloadError', recoverPreload)

const container = document.getElementById('root')
if (!container) throw new Error('Elemento #root ausente.')
const tree = (
  <StrictMode>
    <LandingPage />
  </StrictMode>
)

if (container.hasChildNodes()) {
  hydrateRoot(container, tree)
} else {
  createRoot(container).render(tree)
}
