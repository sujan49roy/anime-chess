import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  // In development the page comes from Vite and the match server runs beside it (npm run server).
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
  build: { chunkSizeWarningLimit: 1500 },
})
