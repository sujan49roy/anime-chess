// Builds a copy for hosts that only serve web files: no online play, and models packed as JSON.
import { execSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const out = 'dist-preview'
execSync(`npx vite build --outDir ${out}`, { stdio: 'inherit', env: { ...process.env, VITE_ONLINE: 'off', VITE_MODELS: 'json' } })
for (const f of readdirSync(`${out}/models`).filter((f) => f.endsWith('.glb'))) {
  writeFileSync(`${out}/models/${f.replace('.glb', '.json')}`, JSON.stringify({ glb: readFileSync(`${out}/models/${f}`, 'base64') }))
  rmSync(`${out}/models/${f}`)
}
