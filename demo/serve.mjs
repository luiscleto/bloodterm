// Serves the demo on this computer only: node demo/serve.mjs [port] [--shell | --host=NAME]
// With --shell, a page that knows the printed key can use bash in a new, empty folder, which is
// deleted at the end. Other pages and other computers can't reach it.
// --host allows one more name, for a proxy in front that makes the demo reachable from a phone. It
// can't be used together with --shell.
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url))), port = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 8790)
const withShell = process.argv.includes('--shell'), key = randomBytes(16).toString('hex')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
const more = process.argv.find((a) => a.startsWith('--host='))?.slice(7)
if (more && withShell) { console.error('--shell and --host together would give a shell to other computers.'); process.exit(1) }
const hosts = [`127.0.0.1:${port}`, `localhost:${port}`, ...(more ? [more] : [])], shells = new Map(), folders = []
const known = (k) => Buffer.byteLength(k ?? '') === key.length && timingSafeEqual(Buffer.from(k), Buffer.from(key))
const number = (s, most) => Math.max(1, Math.min(most, Number(s) || 1))

const answer = async (req, res) => {
  const no = (code) => res.writeHead(code).end()
  // Another site could point its own name at this computer.
  if (!hosts.includes(req.headers.host)) return no(403)
  const url = new URL(req.url, `http://${req.headers.host}`), q = url.searchParams
  if (['/shell', '/input', '/size'].includes(url.pathname)) {
    if (!withShell || !known(q.get('key'))) return no(403)
    if (url.pathname === '/shell') {
      const folder = mkdtempSync(join(tmpdir(), 'bloodterm-')), id = randomBytes(8).toString('hex')
      folders.push(folder)
      const p = spawn('python3', [join(root, 'demo/shell.py'), String(number(q.get('cols'), 1000)), String(number(q.get('rows'), 1000))], {
        cwd: folder, stdio: ['pipe', 'pipe', 'inherit', 'pipe'],
        env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: folder, TERM: 'xterm-256color', COLORTERM: 'truecolor', LANG: 'C.UTF-8', PS1: '\\[\\e[32m\\]demo\\[\\e[0m\\] \\W \\$ ' },
      })
      shells.set(id, p)
      // It may end while something is on its way to it.
      for (const pipe of [p.stdin, p.stdio[3]]) pipe.on('error', () => {})
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'x-shell': id, 'cache-control': 'no-store' })
      p.stdout.pipe(res)
      res.on('close', () => p.kill())
      p.on('exit', () => { shells.delete(id); rmSync(folder, { recursive: true, force: true }); folders.splice(folders.indexOf(folder), 1) })
      return
    }
    const p = shells.get(q.get('id')), body = Buffer.concat(await req.toArray())
    if (!p) return no(404)
    if (url.pathname === '/input') p.stdin.write(body)
    else { const [c, r] = body.toString().split(' '); p.stdio[3].write(`${number(c, 1000)} ${number(r, 1000)}\n`) }
    return no(204)
  }
  if (url.pathname === '/') return res.writeHead(302, { location: '/demo/' }).end()
  const path = normalize(url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname)
  if (!/^\/(demo|web|test)\//.test(path) || !types[extname(path)]) return no(404)
  let body
  try { body = readFileSync(join(root, path)) } catch { return no(404) }
  res.writeHead(200, { 'content-type': types[extname(path)], 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; frame-ancestors 'none'" }).end(body)
}
// Any page in the browser can send requests here, also broken ones.
const server = createServer((req, res) => answer(req, res).catch(() => { if (!res.headersSent) res.writeHead(400); res.end() }))
server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/demo/${withShell ? `?show=shell&key=${key}` : ''}`))
process.on('exit', () => { for (const p of shells.values()) p.kill(); for (const f of folders) rmSync(f, { recursive: true, force: true }) })
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit())
