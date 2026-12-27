import { create } from 'zustand'
import type { Color } from '../game/rules'

/** What the story player shows right now. The director writes it and the buttons and subtitles read it. */
export interface Story {
  /** The whole story, a memory or an ending during a match, or nothing. */
  open: 'story' | 'memory' | 'ending' | null
  view: 'loading' | 'universe' | 'scene' | 'choice' | 'white'
  /** The world that the camera is at; 8 is the Crown. */ stop: number
  title: string; note: string; line: { who?: string; text: string } | null
  /** Seconds into the scene, and its length. */ card: boolean; paused: boolean
  /** The scene is still being fetched. */ waiting: boolean
  failed: boolean
  /** Whose side of the story the match is being played on. */ side: Color | null

  // Kept on this device
  /** How many of the eight shared scenes have been told. */ seen: number
  memories: Record<Color, number>
  /** Which memories to show now, from one number up to another. */ recall: [number, number]
}

const KEY = 'anime-chess:story'
const saved = (): Partial<Story> => { try { const { seen = 0 } = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { seen: Math.min(8, Math.max(0, seen | 0)) } } catch { return {} } }

export const useStory = create<Story>()(() => ({
  open: null, view: 'loading', stop: 0, title: '', note: '', line: null, card: false, paused: false, waiting: false, failed: false, side: null,
  seen: 0, memories: { w: 0, b: 0 }, recall: [0, 0], ...saved(),
}))
useStory.subscribe((s, was) => { if (s.seen !== was.seen) try { localStorage.setItem(KEY, JSON.stringify({ seen: s.seen })) } catch { /* private mode */ } })
