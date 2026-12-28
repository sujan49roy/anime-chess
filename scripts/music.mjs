// Plays every piece of `src/audio/pieces.ts` once and saves it as a finished recording, so that the game only has to play a file.
//   npm install --no-save playwright-core        (and Chrome, and ffmpeg)
//   CHROME=/usr/bin/google-chrome node scripts/music.mjs [name ...]
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'

/** How often each goes round, and how tense it is. A piece with one round is played once. */
const PIECES = { road: 2, sky: 3, match: 4, 'match-hot': [2, 0.7], dawn: 2, family: 3, night: 4, loss: 2, prayer: 2, snow: 3, crown: 4, stars: 3, winter: 5, cradle: 4, clash: 2, charge: 2, win: 1, lose: 1, draw: 1, begin: 1, hum: 1 }
/** Every file is equally loud; `src/audio/score.ts` decides how loud it is heard. */
const LUFS = -19
const only = process.argv.slice(2), out = 'public/sounds/music', list = 'src/audio/music.json'
mkdirSync(out, { recursive: true })
let book = {}; try { book = JSON.parse(readFileSync(list)) } catch { /* the first time */ }
const server = await createServer({ server: { port: 5290, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] }), page = await browser.newPage()
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' })); await page.goto('http://127.0.0.1:5290/blank.html')
const ffmpeg = (args, input) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-i', '-', ...args], { input, maxBuffer: 1 << 28 }); if (r.status) throw new Error(r.stderr.toString()); return r }
for (const [name, how] of Object.entries(PIECES)) {
  if (only.length && !only.includes(name)) continue
  const [rounds, heat] = Array.isArray(how) ? how : [how, 0.1]
  const text = await page.evaluate(async ([name, rounds, heat]) => {
    const { render } = await import('/scripts/music/render.ts'), u = new Uint8Array((await render(name, rounds, heat)).buffer); let s = ''
    for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode(...u.subarray(i, i + 32766)))
    return s
  }, [name, rounds, heat])
  const raw = Buffer.from(text, 'base64'), said = ffmpeg(['-af', 'ebur128=peak=true', '-f', 'null', '-'], raw).stderr.toString(), sum = said.slice(said.lastIndexOf('Summary')), loud = +/I:\s+(\S+)/.exec(sum)[1], file = `${out}/${name}.mp3`
  // What is left of the last echo is faded out; single tips are rounded off instead of cut.
  const long = raw.length / 8 / 48000
  ffmpeg(['-af', `highpass=f=30,volume=${(LUFS - loud).toFixed(2)}dB,alimiter=limit=0.84:level=false,afade=t=out:st=${(long - 1.5).toFixed(2)}:d=1.5`, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '80k', '-ar', '44100', '-y', file], raw)
  book[name] = { long: +long.toFixed(2), mark: createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 10) }
  console.log(name.padEnd(10), `${long.toFixed(0)} s`, `${loud} LUFS before`, `${(readFileSync(file).length / 1024).toFixed(0)} KB`)
}
writeFileSync(list, JSON.stringify(book, null, 1) + '\n')
await browser.close(); await server.close()
