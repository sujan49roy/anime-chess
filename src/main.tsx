import '@fontsource/mochiy-pop-one/latin-400.css'
import '@fontsource/zen-maru-gothic/latin-500.css'
import '@fontsource/zen-maru-gothic/latin-700.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { actions, useStore } from './store'
import { live } from './scene/stage'
import { useSettings } from './settings'
import { startPhone } from './phone'
import { startKeeper } from './keep'
import { useStory } from './story/progress'

if (import.meta.env.DEV) Object.assign(window, { chess: { useStore, useSettings, actions, live } })
startPhone()
createRoot(document.getElementById('root')!).render(<App />)
// The opening is on the screen before anything else is read.
void import('./sound').then(({ startSound }) => startSound())
const landing = () => useStore.getState().phase === 'landing' && !useStory.getState().open
startKeeper(() => landing() && !navigator.userActivation?.hasBeenActive, landing)
