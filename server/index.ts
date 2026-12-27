import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer, type WebSocket } from 'ws'
import { Lobby } from './match.ts'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const PORT = Number(process.env.PORT ?? 8787)
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.glb': 'model/gltf-binary', '.json': 'application/json',
}

// Serves the built web app and the match socket from one address, so one host runs everything.
const http = createServer((req, res) => {
  if (req.url === '/health') return void res.end('ok')
  let path: string
  try { path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])) } catch { return void res.writeHead(400).end() }
  let file = join(DIST, path)
  if (file !== DIST && !file.startsWith(DIST + sep)) return void res.writeHead(403).end()
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) return void res.writeHead(404).end('Not found')
  const hashed = path.startsWith(`${sep}assets${sep}`)
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  })
  createReadStream(file).pipe(res)
})

const lobby = new Lobby()
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 1024 })
const alive = new WeakSet<WebSocket>()

wss.on('connection', (socket) => {
  alive.add(socket)
  let budget = 20 // messages allowed in the current second
  const refill = setInterval(() => { budget = 20 }, 1000)
  const session = lobby.connect({
    send: (m) => { if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(m)) },
    close: () => socket.close(4000, 'Opened in another tab'),
  })
  socket.on('pong', () => alive.add(socket))
  socket.on('message', (data) => { if (budget-- > 0) session.message(String(data)); else socket.close(1008, 'Too many messages') })
  socket.on('error', () => socket.terminate())
  socket.on('close', () => { clearInterval(refill); session.close() })
})

// Drops connections that vanished without closing, so the friend sees "away" promptly.
setInterval(() => {
  for (const s of wss.clients) {
    if (!alive.has(s)) { s.terminate(); continue }
    alive.delete(s)
    s.ping()
  }
}, 15_000)
setInterval(() => lobby.sweep(), 60_000)

http.listen(PORT, () => console.log(`Anime chess is running on http://localhost:${PORT}`))
