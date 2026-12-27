import '@fontsource/dela-gothic-one/latin-400.css'
import '@fontsource/zen-maru-gothic/latin-500.css'
import '@fontsource/zen-maru-gothic/latin-700.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { actions, useStore } from './store'
import { live } from './scene/stage'

if (import.meta.env.DEV) Object.assign(window, { chess: { useStore, actions, live } })
createRoot(document.getElementById('root')!).render(<App />)
