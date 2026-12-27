import { create } from 'zustand'

/** Choices that belong to this device and outlast a visit. */
export interface Settings { sound: boolean; calm: boolean }

const KEY = 'anime-chess:settings'
const saved = (): Partial<Settings> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
const wantsLess = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** `calm` is the reduced effects option. It starts on for people whose device asks for less motion. */
export const useSettings = create<Settings>()(() => ({ sound: true, calm: wantsLess, ...saved() }))
useSettings.subscribe((s) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } })
export const calm = () => useSettings.getState().calm
