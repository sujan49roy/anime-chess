import '@fontsource/mochiy-pop-one/latin-400.css'
import '@fontsource/zen-maru-gothic/latin-500.css'
import '@fontsource/zen-maru-gothic/latin-700.css'
import './style.css'
import gsap from 'gsap'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { actions, useStore } from './store'
import { heavens } from './scene/Sky'
import { live } from './scene/stage'
import { useSettings } from './settings'
import { startPhone } from './phone'
import { startSound } from './sound'

if (import.meta.env.DEV) Object.assign(window, { chess: { useStore, useSettings, actions, live, heavens } })
// Keep flights on the clock when a frame is late, instead of stretching them.
gsap.ticker.lagSmoothing(0)
startSound()
startPhone()
createRoot(document.getElementById('root')!).render(<App />)
