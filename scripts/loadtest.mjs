// Plays many online matches at once and reports how long each move takes to reach the other player.
//   npm run loadtest -- [matches] [seconds between moves] [server]
import { Chess } from 'chess.js'
import WebSocket from 'ws'

const [matches = 200, pause = 1, url = 'ws://localhost:8787/ws'] = process.argv.slice(2).map((v, i) => (i < 2 ? +v : v))
// Games are written before the clock starts, so this script does not slow down what it measures.
const games = Array.from({ length: 40 }, () => {
  const chess = new Chess(), line = []
  for (let all; line.length < 40 && (all = chess.moves({ verbose: true })).length && !chess.isInsufficientMaterial();) {
    const m = all[(Math.random() * all.length) | 0]
    chess.move(m); line.push(m.from + m.to + (m.promotion ?? ''))
  }
  return line
})
const delays = [], sent = new Map(), finals = []
let failed = 0

function match(id) {
  return new Promise((done) => {
    const game = games[id % games.length], seats = [new WebSocket(url)]
    let over = false
    const end = (ok) => { if (over) return; over = true; if (!ok) failed++; seats.forEach((s) => s.close()); done() }
    let n = 0
    const next = () => {
      if (n === game.length) return end(true)
      const at = n++
      setTimeout(() => { sent.set(`${id}:${at}`, performance.now()); seats[at % 2].send(JSON.stringify({ t: 'move', u: game[at], n: at })) }, pause * 1000 * (0.5 + Math.random()))
    }
    const listen = (seat) => (data) => {
      const m = JSON.parse(data)
      if (m.t === 'joined' && seat === 0) {
        const b = (seats[1] = new WebSocket(url))
        b.on('open', () => b.send(JSON.stringify({ t: 'join', code: m.code })))
        b.on('message', listen(1)); b.on('error', () => end(false)); b.on('close', () => end(false))
      } else if (m.t === 'joined') next()
      else if (m.t === 'error') { finals.push(m.code); end(false) }
      else if (m.t === 'moved' && m.n % 2 !== seat) {
        const key = `${id}:${m.n}`
        delays.push(performance.now() - sent.get(key)); sent.delete(key)
        next()
      }
    }
    seats[0].on('open', () => seats[0].send(JSON.stringify({ t: 'create' })))
    seats[0].on('message', listen(0)); seats[0].on('error', () => end(false)); seats[0].on('close', () => end(false))
  })
}

console.log(`${matches} matches, ${matches * 2} players, about ${Math.round(matches / pause)} moves a second`)
await Promise.all(Array.from({ length: matches }, async (_, i) => { await new Promise((r) => setTimeout(r, i * 5)); await match(i) }))
delays.sort((a, b) => a - b)
const at = (p) => delays[Math.min(delays.length - 1, Math.floor(delays.length * p))]?.toFixed(1)
console.log(`${delays.length} moves arrived. Delay in ms: half under ${at(0.5)}, 95% under ${at(0.95)}, 99% under ${at(0.99)}, worst ${at(1)}`)
console.log(`${failed} matches failed${finals.length ? ': ' + [...new Set(finals)].join(', ') : ''}`)
process.exit(failed ? 1 : 0)
