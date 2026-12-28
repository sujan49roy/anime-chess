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
// Such a host cannot put the game on a home screen, so nothing asks for the files of that.
for (const page of [`${out}/index.html`, `${out}/classic.html`]) writeFileSync(page, readFileSync(page, 'utf8').replace(/^.*rel="(manifest|apple-touch-icon)".*\n/gm, ''))
for (const f of ['app', 'app.webmanifest']) rmSync(`${out}/${f}`, { recursive: true, force: true })
