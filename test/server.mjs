// The example server, as a person uses it: through a line that can break or freeze.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { connect, createServer } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { sleep } from './browser.mjs'
const at = new URL('../examples/server/', import.meta.url).pathname, PASSWORD = 'only for this test'
const listen = (server) => new Promise((r) => { server.listen(0, '127.0.0.1', () => r(server.address().port)) })
// The example gets bloodterm as it is here, not as it is on npm.
const web = (name) => new URL(`../web/${name}`, import.meta.url).href
const ours = `import { registerHooks } from 'node:module'
const ours = { bloodterm: '${web('terminal.js')}', 'bloodterm/headless.js': '${web('headless.js')}' }
registerHooks({ resolve: (name, context, next) => next(ours[name] ?? name, context) })`
const RUN = ['--import', `data:text/javascript,${encodeURIComponent(ours)}`, join(at, 'server.js')]
// Prints numbers until nobody takes them any more, and ends.
const FILL = `import os, time
os.set_blocking(1, False)
n = stuck = 0; rest = b''
while stuck < 50:
    if not rest: n += 1; rest = b'%d\\n' % n
    try: rest = rest[os.write(1, rest):]; stuck = 0
    except BlockingIOError: stuck += 1; time.sleep(.02)
open('last', 'w').write(str(n - 1))`
export default async ({ ok, browser, draw }) => {
  if (!existsSync(join(at, 'node_modules'))) return console.log('    server: skipped, it needs `npm ci` in examples/server')
  const start = (env) => ({ ...process.env, PASSWORD, ...env }), refuses = (env) => spawnSync(process.execPath, RUN, { env: start(env), timeout: 5000 }).stderr.toString().startsWith(Object.keys(env)[0] === 'ORIGIN' ? 'ORIGIN has' : 'Set PASSWORD')
  ok('it starts only with a good password, and with https for others', refuses({ PASSWORD: '' }) && refuses({ PASSWORD: 'short' }) && refuses({ ORIGIN: 'http://shell.example' }))

  // The line between the browser and the server.
  const lines = new Set(), spare = createServer(), PORT = await listen(spare)
  await new Promise((r) => { spare.close(r) })
  const line = createServer((a) => {
    const b = connect(PORT, '127.0.0.1'), ends = [a, b]
    lines.add(ends)
    for (const [from, to] of [[a, b], [b, a]]) { from.on('error', () => {}); from.on('close', () => { to.destroy(); lines.delete(ends) }); from.pipe(to) }
  })
  const front = await listen(line), origin = `http://localhost:${front}`
  const cut = () => { for (const ends of lines) ends[0].destroy() }
  const freeze = (on) => { for (const [a, b] of lines) if (on) b.unpipe(a); else b.pipe(a) }
  const cache = join(homedir(), '.cache/bloodterm-test')
  mkdirSync(cache, { recursive: true })
  const HOME = mkdtempSync(join(cache, 'home-')), pages = []
  const server = spawn(process.execPath, RUN, { env: start({ PORT, ORIGIN: origin, HOME, SHELL: '/bin/bash', PS1: '$ ' }), stdio: ['ignore', 'pipe', 'inherit'] })
  try {
    await new Promise((r, no) => { server.stdout.once('data', r); server.once('exit', () => no(Error('the server ended at once'))) })
    const ask = (path, { body, ...headers } = {}) => new Promise((r) => {
      const q = request({ port: PORT, host: '127.0.0.1', path, method: body === undefined ? 'GET' : 'POST', headers }, (res) => { r({ code: res.statusCode, to: res.headers.location, cookie: res.headers['set-cookie']?.[0] }); res.resume() })
      q.on('upgrade', (res, socket) => { r({ code: 101 }); socket.destroy() }); q.on('error', () => r({ code: 0 })); q.end(body)
    })
    const log = (password, from = origin) => ask('/login', { body: `password=${encodeURIComponent(password)}`, origin: from })
    const upgrade = (headers) => ask('/shell?name=x&cols=80&rows=24', { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': 13, 'sec-websocket-key': 'AAAAAAAAAAAAAAAAAAAAAA==', ...headers })
    const { cookie: given } = await log(PASSWORD), cookie = given.split(';')[0]
    ok('the cookie is out of reach for scripts and other sites', /; HttpOnly/.test(given) && /; SameSite=Strict/.test(given) && !/; Secure/.test(given), given)
    const codes = [await upgrade({ origin }), await upgrade({ cookie }), await upgrade({ cookie, origin: 'http://evil.example' }), await upgrade({ cookie: 'login=x', origin }), await upgrade({ cookie, origin }), await log(PASSWORD, 'http://evil.example')].map((r) => r.code)
    ok('a shell needs the cookie and our own page', codes.join() === '403,403,403,403,101,403', codes)
    const odd = [await ask('//'), await ask('/../server.js'), await ask('/%2e%2e/server.js'), await ask('/%'), await upgrade({ cookie, origin, 'sec-websocket-key': 'x' })].map((r) => r.code)
    ok('odd requests get nothing', odd.join() === '404,404,404,404,400', odd)

    const visit = async (size) => {
      const p = await browser.open(origin, size)
      pages.push(p)
      await p.until(`document.querySelector('#password') && document.readyState === 'complete'`)
      return p
    }
    const ready = async (p) => { await p.until(`(await import('/page.js').then((m) => window.term = m.term)) && document.querySelector('#note').textContent === ''`); return p }
    const enter = async (p, text) => { await p.type(text); await p.key('Enter') }
    const tryIn = async (p, password) => { await p.run(`document.querySelector('#password').focus()`); await p.type(password); await p.click(await p.middle('form button')) }
    const logIn = async (p) => { await tryIn(p, PASSWORD); await p.until(`location.pathname === '/' && document.querySelector('#term')`); return ready(p) }
    const a = await visit({ width: 800, height: 500 })
    await tryIn(a, 'not the password')
    ok('a wrong password says so', await a.soon(`document.querySelector('#wrong')?.checkVisibility() && !document.querySelector('#wait').checkVisibility()`))
    await logIn(a); await a.click(await a.middle('#term'))
    const size = (p) => p.run('return `${term.size.rows} ${term.size.cols}`'), fits = (p) => p.soon('term.size.cols === term.fits.cols && term.size.rows === term.fits.rows')
    await enter(a, 'here=yes; echo "$((6*7)) 日本 ${PASSWORD-none}"; stty size')
    ok('there is a shell, which knows its size but not the password', await a.shows('42 日本 none') && await a.shows(await size(a)), await a.text())
    const was = await a.text()
    await a.run('setTimeout(() => location.reload())'); await sleep(100); await ready(a); await a.click(await a.middle('#term'))
    ok('after a reload it is as it was', await a.shows(was.trimEnd()), [await a.text(), was])

    // The last numbers up to one, each once and in order.
    const counts = (p, to) => p.run(`while (term.waiting) await new Promise((r) => setTimeout(r, 5)); const n = term.text().split('\\n').filter((l) => /^\\d+$/.test(l)).map(Number).slice(-9000); return n.length === 9000 && n.at(-1) === ${to} && n.every((v, i) => !i || v === n[i - 1] + 1)`)
    const note = (text) => a.until(`document.querySelector('#note').textContent${text}`)
    await enter(a, 'seq 1000000; echo "still $here"')
    await sleep(150); cut(); await note(` !== ''`); await note(` === ''`)
    ok('a lost connection in a flood comes back by itself', await a.shows('still yes', 15000) && await counts(a, 1000000), await a.text())
    // Slower and no more than is kept, so that a gap where the page joins again would be seen.
    await enter(a, 'clear; for i in {1..9000}; do echo $i; ((i % 20)) || sleep .003; done; echo all')
    for (let i = 0; i < 3; i++) { await sleep(150); cut(); await note(` !== ''`); await note(` === ''`) }
    const early = !(await a.text()).includes('all')
    ok('with nothing lost, doubled or out of order', await a.shows('all', 9000) && early && await counts(a, 9000), early)

    const same = async () => { for (let i = 0; i < 100; i++) { if (await a.run('return term.text()') === await b.run('return term.text()')) return true; await sleep(20) } return false }
    const b = await logIn(await visit({ width: 390, height: 700, touch: true }))
    ok('a second page sees the same, with its own size', await fits(b) && await a.soon(`term.size.cols === ${(await b.run('return term.size')).cols}`) && await same())
    await b.tap(await b.middle('#term')); await enter(b, 'clear; stty size; seq 100000; echo both')
    ok('both get what follows', await a.shows('both') && await b.shows('both') && await counts(a, 100000) && await counts(b, 100000))
    await enter(b, `clear; printf '\\e[6n\\e[14t'; sleep .5; read -rst .1 -n 99 all; printf '%q\\n' "$all"`)
    const dots = await b.run('return [term.size.rows * term.cell.height, term.size.cols * term.cell.width].map((n) => Math.round(n * devicePixelRatio)).join(";")')
    ok('a question of a program gets one answer, right for this page', await b.shows(`$'\\E[1;1R\\E[4;${dots}t'`), [dots, await b.text()])
    await b.cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 400, deviceScaleFactor: 1, mobile: true })
    ok('with the keyboard open less fits', await b.soon('term.fits.rows < 25') && await fits(b))
    await enter(b, 'clear; stty size; sleep 60')
    ok('and the shell knows', await b.shows(await size(b)), await b.text())
    await b.tap(await b.middle('#ctrl')); await b.type('c')
    ok('Ctrl+C with the button stops a program', await b.shows('^C'), await b.text())
    await b.tap(await b.middle('[data-key=ArrowUp]'))
    ok('an arrow brings the last command back', await b.shows('$ clear; stty size; sleep 60'), await b.text())
    await b.tap(await b.middle('#ctrl')); await b.type('c')
    await a.click(await a.middle('#term'))
    ok('the page used last decides the size', await fits(a) && await b.soon('term.size.cols > term.fits.cols'))

    // A page that takes nothing: the shell waits instead of filling the server's memory.
    freeze(true)
    await a.type('seq 1000000; touch through'); await a.key('Enter')
    await sleep(2000)
    ok('the shell waits for a page that is stuck', !existsSync(join(HOME, 'through')))
    freeze(false)
    ok('and goes on with it', await a.soon(`!term.waiting && /1000000\\n\\$/.test(term.text())`, 15000), await a.text())
    ok('with every line', await counts(a, 1000000) && existsSync(join(HOME, 'through')))

    writeFileSync(join(HOME, 'fill.py'), FILL)
    freeze(true)
    await enter(a, 'exec python3 fill.py')
    for (let i = 0; i < 400 && !existsSync(join(HOME, 'last')); i++) await sleep(20)
    await sleep(500); freeze(false)
    ok('the end of the shell is said on every page', await a.soon(`document.querySelector('#note').textContent === 'The shell has ended.'`, 9000) && await b.soon(`document.querySelector('#again').checkVisibility()`))
    const last = readFileSync(join(HOME, 'last'), 'utf8')
    ok('with all that was printed before, also when it had to wait', (await a.run('return term.text()')).includes(`\n${last}\n`), [last, await a.text()])
    await a.click(await a.middle('#again')); await ready(a); await a.run('term.focus()'); await enter(a, 'echo "new ${here-shell}"')
    ok('a new one starts', await a.shows('new shell'), await a.text())

    for (let i = 0; i < 10; i++) await log('wrong')
    ok('guessing has an end', (await log(PASSWORD)).to === '/login.html#wait')
    server.kill()
    await a.until(`document.querySelector('#note').textContent.startsWith('Connecting')`)
    for (const p of pages) { const errors = p.logs.filter((l) => /THROWN|error|Refused|violates/i.test(l) && !/WebSocket|ERR_/.test(l)); ok('nothing went wrong on the page', !errors.length, errors) }
  } finally {
    server.kill(); cut(); line.close()
    for (const p of pages) await p.close().catch(() => {})
    rmSync(HOME, { recursive: true, force: true })
  }
}
