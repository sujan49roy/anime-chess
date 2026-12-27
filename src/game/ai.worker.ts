import { Engine } from './engine'

export type Level = 'easy' | 'medium' | 'hard'
export interface AiRequest { id: number; fen: string; moves: string[]; level: Level }

const LEVELS = {
  easy: { depth: 1, ms: 200, noise: 140 },
  medium: { depth: 3, ms: 700, noise: 25 },
  hard: { depth: 12, ms: 1400 },
}
self.onmessage = ({ data }: MessageEvent<AiRequest>) => {
  const engine = new Engine(data.fen)
  for (const m of data.moves) engine.play(m)
  const best = engine.think(LEVELS[data.level])
  self.postMessage({ id: data.id, move: best?.move ?? null, score: best?.score ?? 0 })
}
