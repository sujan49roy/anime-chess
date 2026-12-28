import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import { WebSocketServer, type WebSocket } from 'ws'
import { Tickets } from './limits.ts'
import { Lobby } from './match.ts'
import { MemoryStore, RedisStore } from './store.ts'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const PORT = Number(process.env.PORT ?? 8787)
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.glb': 'model/gltf-binary', '.json': 'application/json', '.mp3': 'audio/mpeg',
}
const SQUEEZE = new Set(['.html', '.js', '.css', '.svg', '.json', '.glb'])
const brotli = promisify(brotliCompress)

/** Lifts the per-address limits. Only for `npm run loadtest` on your own machine. */
const LOADTEST = process.env.LOADTEST === '1'
const store = process.env.REDIS_URL ? new RedisStore(process.env.REDIS_URL) : new MemoryStore()
// Without SESSION_SECRET, seats cannot be reclaimed after the server restarts.
const lobby = new Lobby(store, new Tickets(process.env.SESSION_SECRET ?? randomBytes(32).toString('hex')), LOADTEST)
let draining = false

const cache = new Map<string, Promise<{ plain: Buffer; small?: Buffer; tag: string }>>()
function load(file: string) {
  const { mtimeMs, size } = statSync(file), tag = `"${size.toString(36)}-${Math.round(mtimeMs).toString(36)}"`, key = file + tag
  let hit = cache.get(key)
  if (!hit) {
    const plain = readFileSync(file)
    hit = !SQUEEZE.has(extname(file)) ? Promise.resolve({ plain, tag })
      : brotli(plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).then((small) => ({ plain, small, tag }))
    cache.set(key, hit)
  }
  return hit
}

// Serves the built web app and the match socket from one address, so one host runs everything.
const http = createServer(async (req, res) => {
  if (req.url === '/health') return void res.writeHead(draining ? 503 : 200).end(draining ? 'restarting' : 'ok')
  let path: string
  try { path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])) } catch { return void res.writeHead(400).end() }
  let file = join(DIST, path)
  if (file !== DIST && !file.startsWith(DIST + sep)) return void res.writeHead(403).end()
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) return void res.writeHead(404).end('Not found')
  try {
    const { plain, small, tag } = await load(file)
    const head: Record<string, string> = {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', ETag: tag, Vary: 'Accept-Encoding',
      // Built files have a hash in their name, and art has one in its address, so neither ever changes there.
      'Cache-Control': path.startsWith(`${sep}assets${sep}`) || /[?&]v=/.test(req.url ?? '') ? 'public, max-age=31536000, immutable' : file.endsWith('.html') || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600, stale-while-revalidate=604800',
    }
    if (req.headers['if-none-match']?.includes(tag)) return void res.writeHead(304, head).end()
    const useSmall = small && String(req.headers['accept-encoding']).includes('br')
    if (useSmall) head['Content-Encoding'] = 'br'
    const body = useSmall ? small : plain
    res.writeHead(200, { ...head, 'Content-Length': body.length }).end(req.method === 'HEAD' ? undefined : body)
  } catch { res.writeHead(500).end() }
})

/** Render's edge sets this header itself, so it can be trusted there and nowhere else. */
const address = (req: IncomingMessage) => (process.env.RENDER && String(req.headers['cf-connecting-ip'] ?? '')) || req.socket.remoteAddress || 'unknown'

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 1024, perMessageDeflate: { threshold: 1024 } })
const alive = new WeakSet<WebSocket>()
const perAddress = new Map<string, number>()

wss.on('connection', (socket, req) => {
  const ip = address(req), open = perAddress.get(ip) ?? 0
  if (draining) return socket.close(1012)
  if (open >= (LOADTEST ? Infinity : 24)) return socket.close(1008, 'Too many connections')
  perAddress.set(ip, open + 1)
  alive.add(socket)
  const session = lobby.connect({
    send: (m) => { if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(m)) },
    close: (why) => (why === 'elsewhere' ? socket.close(4000, 'Opened in another tab') : socket.close(1008, 'Too many messages')),
  }, ip)
  socket.on('message', (data) => { alive.add(socket); void session.message(String(data)) })
  socket.on('pong', () => alive.add(socket))
  socket.on('error', () => socket.terminate())
  socket.on('close', () => {
    const n = (perAddress.get(ip) ?? 1) - 1
    if (n) perAddress.set(ip, n); else perAddress.delete(ip)
    void session.close()
  })
})

// Drops connections that vanished without closing, so the friend sees it promptly.
setInterval(() => {
  for (const s of wss.clients) {
    if (!alive.has(s)) { s.terminate(); continue }
    alive.delete(s)
    s.ping()
  }
}, 15_000)
setInterval(() => { lobby.beat(); if (store instanceof MemoryStore) store.sweep() }, 20_000)

// A deploy or restart: stop taking players, tell everyone to reconnect, then let go.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => {
  draining = true
  for (const s of wss.clients) if (s.readyState === s.OPEN) s.send(JSON.stringify({ t: 'restarting' }))
  setTimeout(() => { for (const s of wss.clients) s.close(1012, 'Restarting') }, 500)
  setTimeout(async () => { await store.close(); process.exit(0) }, 3000)
})

http.listen(PORT, () => console.log(`Anime chess is running on http://localhost:${PORT} with ${process.env.REDIS_URL ? 'Redis' : 'in-memory'} matches`))
