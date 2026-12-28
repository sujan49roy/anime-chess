import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** What each file of the public folder holds, as a short mark. It goes into the address, so a browser may keep a file for good and still sees at once when it has changed. See src/files.ts. */
function marks(): Plugin {
  const id = 'virtual:marks', from = join(import.meta.dirname, 'public')
  return {
    name: 'marks', resolveId: (x) => (x === id ? `\0${id}` : null),
    load(x) {
      if (x !== `\0${id}`) return null
      const all = readdirSync(from, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(glb|bin|webp)$/.test(f.name)).map((f) => join(f.parentPath, f.name))
      return `export default ${JSON.stringify(Object.fromEntries(all.map((f) => [f.slice(from.length + 1).replaceAll('\\', '/'), createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8)]).sort()))}`
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), marks()],
  worker: { format: 'es' },
  // In development the page comes from Vite and the match server runs beside it (npm run server).
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
  // Two pages: the 3D game, and ordinary chess on a flat board, which loads nothing of the first.
  build: { chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'classic.html'] } },
})
