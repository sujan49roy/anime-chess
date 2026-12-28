import { create } from 'zustand'

/** Choices that belong to this device and outlast a visit. */
export interface Settings { sound: boolean; calm: boolean }

const KEY = 'anime-chess:settings'
/** Sound that was switched off before the opening had a button for it comes back once: nobody could see that it was off. */
const ROUND = 2
const saved = (): Partial<Settings> => { try { const { round, sound, ...rest } = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return round === ROUND && typeof sound === 'boolean' ? { ...rest, sound } : rest } catch { return {} } }
const wantsLess = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** `calm` is the reduced effects option. It starts on for people whose device asks for less motion. */
export const useSettings = create<Settings>()(() => ({ sound: true, calm: wantsLess, ...saved() }))
useSettings.subscribe((s) => { try { localStorage.setItem(KEY, JSON.stringify({ ...s, round: ROUND })) } catch { /* private mode */ } })
/** Lets the style sheet stop its own motion too. */
const mark = (on: boolean) => { if (typeof document !== 'undefined') document.documentElement.classList.toggle('calm', on) }
mark(useSettings.getState().calm)
useSettings.subscribe((s) => mark(s.calm))
export const calm = () => useSettings.getState().calm
