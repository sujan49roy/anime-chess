// Builds a copy for hosts that only serve web files: no online play, and models packed as JSON.
import { execSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const out = 'dist-preview'
execSync(`npx vite build --outDir ${out}`, { stdio: 'inherit', env: { ...process.env, VITE_ONLINE: 'off', VITE_MODELS: 'json' } })
for (const folder of ['models', 'characters', 'story', 'war']) for (const f of readdirSync(`${out}/${folder}`).filter((f) => /\.(glb|bin)$/.test(f))) {
  const file = `${out}/${folder}/${f}`
  writeFileSync(file.replace(/\.(glb|bin)$/, '.json'), JSON.stringify({ glb: readFileSync(file, 'base64') }))
  rmSync(file)
}
