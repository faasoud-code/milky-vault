// The window's starting point.
import '@fontsource-variable/inter'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { EMPTY_LOOK, type LookSettings } from '@shared/look'
import { App } from './App'
import './styles/global.css'
import { applyTheme } from './theme/applyTheme'
import { buildTheme } from './theme/look'

// Load your look changes first, so the galaxy doesn't flash in the default colors.
window.vault
  .lookGet()
  .catch((): LookSettings => EMPTY_LOOK)
  .then((look) => {
    applyTheme(buildTheme(look))
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App initialLook={look} />
      </StrictMode>
    )
  })
