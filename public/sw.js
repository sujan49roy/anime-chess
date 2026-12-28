// Keeps the game in the browser, so that it opens at once the next time, also while its server is still waking up.
// Every file that is kept has the mark of what it holds in its address (src/files.ts, or the name that the build gave
// it), so a new version of the game never meets an old file. The page itself is always asked for first.
const KEPT = 'anime-chess', PAGE = './__page', LAST = './__last'
/** How long the server may take to answer before the page from last time is shown, in milliseconds. */
const PATIENCE = 2500

addEventListener('install', () => skipWaiting())
addEventListener('activate', (e) => e.waitUntil(clients.claim()))
addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url)
  // Music is read in pieces, which the browser does best by itself.
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range') || request.destination === 'audio') return
  if (request.mode === 'navigate') { if (url.pathname === new URL('./', location.href).pathname || url.pathname.endsWith('/index.html')) e.respondWith(page(e)) }
  else if (url.searchParams.has('v') || url.pathname.includes('/assets/')) e.respondWith(kept(e))
})

async function kept(e) {
  const store = await caches.open(KEPT), hit = await store.match(e.request.url)
  if (hit) return hit
  const answer = await fetch(e.request)
  if (answer.status === 200) {
    const copy = answer.clone(), url = e.request.url
    // An older state of the same file has had its time.
    e.waitUntil(store.keys(url, { ignoreSearch: true }).then((all) => Promise.all(all.map((r) => store.delete(r)))).then(() => store.put(url, copy)).catch(() => {}) /* the device is full */)
  }
  return answer
}

const html = (text) => new Response(text, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
async function page(e) {
  const store = await caches.open(KEPT), before = await store.match(PAGE).then((r) => r?.text())
  // A host that is starting up may send a page of its own. Only the game's page counts.
  const asked = fetch(e.request).then(async (r) => { const text = await r.text(); if (!r.ok || !text.includes('id="root"')) throw new Error('not the game'); return text })
  // It is only kept together with the code it starts with, so that it can always open by itself.
  const safe = asked.then(async (text) => {
    for (const [, name] of text.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)) { const url = new URL(name, location.href).href; if (!await store.match(url)) await store.add(url) }
    await store.put(PAGE, html(text))
  })
  e.waitUntil(safe.catch(() => {}))
  let text
  try { text = before ? await Promise.race([asked, new Promise((r) => setTimeout(r, PATIENCE, before))]) : await asked } catch { text = before }
  if (!text) return fetch(e.request)
  // The server was late, and what it has now is newer than what is shown: the page decides when to change.
  e.waitUntil(safe.then(() => asked).then(async (now) => { if (now !== text) (await clients.get(e.resultingClientId))?.postMessage('newer') }).catch(() => {}))
  e.waitUntil(tidy(store, text).catch(() => {}))
  return html(text)
}
/** Once a new version is really shown, the code of the one before it can go. */
async function tidy(store, text) {
  const last = await store.match(LAST).then((r) => r?.text())
  if (last === text) return
  if (last) for (const { url } of await store.keys()) if (url.includes('/assets/') && !text.includes(url.split('/').pop())) await store.delete(url)
  await store.put(LAST, html(text))
}
