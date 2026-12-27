// Gives whoever knows the password a shell in the browser. README.md says how to run it.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { WebSocketServer } from 'ws'
import { openShell } from './shell.js'

const { PASSWORD = '', PORT = 8080, HOST = '127.0.0.1', ORIGIN = `http://localhost:${PORT}` } = process.env
const MOST_SHELLS = 8, WRONG_A_MINUTE = 10, LOGIN_LASTS = 7 * 24 * 3600, BEAT = 15000
const { origin, protocol, hostname } = new URL(ORIGIN), secure = protocol === 'https:'
const refuse = (why) => { console.error(why); process.exit(1) }
if (PASSWORD.length < 12) refuse('Set PASSWORD to at least 12 characters: whoever knows it has a shell as you.')
if (!secure && !['localhost', '127.0.0.1'].includes(hostname)) refuse('ORIGIN has to start with https:// unless it is this computer.')
// The shells get the rest of the environment.
delete process.env.PASSWORD

// ---- Files: read once, so no address can lead to any other.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }
const files = new Map(), here = dirname(fileURLToPath(import.meta.url))
const hash = (data) => createHash('sha256').update(data).digest()
for (const [at, folder] of [['/', join(here, 'public')], ['/bloodterm/', dirname(fileURLToPath(import.meta.resolve('bloodterm')))]]) {
  for (const name of readdirSync(folder, { recursive: true })) {
    const type = TYPES[extname(name)]
    if (!type) continue
    const body = gzipSync(readFileSync(join(folder, name)))
    files.set(at + name, { body, headers: { 'content-type': type, 'content-encoding': 'gzip', 'cache-control': 'no-cache', etag: `"${hash(body).toString('hex')}"` } })
  }
}

// ---- Login
const logins = new Map() // the cookie's value -> when it ends
let wrong = 0
setInterval(() => { wrong = 0 }, 60000)
const loggedIn = (req) => logins.get(/(?:^|; )login=(\w+)/.exec(req.headers.cookie)?.[1]) > Date.now()
const login = async (req, res) => {
  let body = ''
  for await (const part of req) if ((body += part).length > 1000) return res.writeHead(413).end()
  // While there were too many, the right one doesn't count either: otherwise guessing could go on.
  if (wrong >= WRONG_A_MINUTE) return res.writeHead(303, { location: '/login.html#wait' }).end()
  if (!timingSafeEqual(hash(new URLSearchParams(body).get('password') ?? ''), hash(PASSWORD))) {
    wrong++
    return res.writeHead(303, { location: '/login.html#wrong' }).end()
  }
  const id = randomBytes(32).toString('hex')
  logins.set(id, Date.now() + LOGIN_LASTS * 1000)
  res.writeHead(303, { location: '/', 'set-cookie': `login=${id}; Path=/; Max-Age=${LOGIN_LASTS}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}` }).end()
}

const HEADERS = new Map(Object.entries({
  'content-security-policy': `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self' ${origin.replace('http', 'ws')}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
}))
const answer = async (req, res) => {
  const [path] = req.url.split('?')
  res.setHeaders(HEADERS)
  if (req.method === 'POST' && path === '/login') return req.headers.origin === origin ? login(req, res) : res.writeHead(403).end(`Open ${origin} instead.`)
  if (path === '/' && !loggedIn(req)) return res.writeHead(303, { location: '/login.html', 'cache-control': 'no-store' }).end()
  const file = files.get(path === '/' ? '/index.html' : path)
  if (!file) return res.writeHead(404).end()
  if (req.headers['if-none-match'] === file.headers.etag) return res.writeHead(304, file.headers).end()
  res.writeHead(200, file.headers).end(file.body)
}
const server = createServer((req, res) => answer(req, res).catch(() => res.destroy()))

// ---- Shells
// Only large pieces are compressed, above all the screen for a page that joins.
const shells = new Map(), sockets = new WebSocketServer({ noServer: true, maxPayload: 16 << 20, perMessageDeflate: { threshold: 8192, serverNoContextTakeover: true } })
const visit = async (ws, asked) => {
  const name = asked.get('name'), size = [asked.get('cols'), asked.get('rows')]
  ws.alive = true
  ws.on('message', () => { ws.alive = true })
  ws.on('error', () => {}) // ws closes it by itself
  if (!shells.has(name)) {
    if (!asked.has('start')) return ws.close(4000, 'The shell has ended.')
    if (shells.size >= MOST_SHELLS) return ws.close(4000, 'Too many shells are open.')
    shells.set(name, openShell(size, () => shells.delete(name)))
  }
  let shell
  try { shell = await shells.get(name) } catch (e) { console.error(e); shells.delete(name); return ws.close(4000, 'No shell could be opened.') }
  shell.join(ws, size)
}
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => {})
  const [path, asked] = req.url.split('?')
  // A browser always says which site a page is from. The cookie alone would also come from other ports of this computer.
  if (path !== '/shell' || req.headers.origin !== origin || !loggedIn(req)) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
  sockets.handleUpgrade(req, socket, head, (ws) => visit(ws, new URLSearchParams(asked)))
})
// A page that says nothing between two beats is gone, or asleep in a pocket: it can come back later.
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!ws.alive) ws.terminate()
    ws.alive = false
    ws.send('beat')
  }
}, BEAT)
server.listen(PORT, HOST, () => console.log(`Ready: ${origin}`))
