// The page for ttyd: with something that speaks as ttyd does, and with ttyd itself where it is installed.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { createServer as listenOn } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { sleep } from './browser.mjs'

const at = new URL('../examples/', import.meta.url).pathname
export default async ({ ok, browser, draw }) => {
  if (!existsSync(join(at, 'server/node_modules'))) return console.log('    ttyd: skipped, it needs `npm ci` in examples/server')
  const need = createRequire(join(at, 'server/server.js')), { WebSocketServer } = need('ws'), pty = need('node-pty')
  const cache = join(homedir(), '.cache/bloodterm-test')
  mkdirSync(cache, { recursive: true })
  const HOME = mkdtempSync(join(cache, 'ttyd-')), page = join(HOME, 'ttyd.html'), pages = [], env = { HOME, PATH: process.env.PATH, PS1: '$ ', TERM: 'xterm-256color' }
  const built = spawnSync(process.execPath, [join(at, 'ttyd/build.mjs'), page]); if (built.status) throw Error(String(built.stderr))
  const shell = ['bash', ['--norc', '--noprofile']]
  const visit = async (url, size) => { const p = await browser.open(url, size); pages.push(p); await p.until(`window.term?.painter && document.querySelector('#note').textContent === ''`); return p }
  const enter = async (p, line) => { await p.run('term.focus()'); await p.type(line); await p.key('Enter') }
  // What has to work with both.
  const works = async (who, url) => {
    const p = await visit(url, { width: 800, height: 500 })
    ok(`${who}: it draws as this browser can`, await p.run('return term.painter') === draw)
    ok(`${who}: the shell is there`, await p.shows('$'))
    await enter(p, 'echo $((6*7)) é; stty size')
    const size = await p.run('return `${term.size.rows} ${term.size.cols}`')
    ok(`${who}: it takes what is typed, and knows its size`, await p.shows('42 é') && await p.shows(size), await p.text())
    await p.cmd('Emulation.setDeviceMetricsOverride', { width: 600, height: 400, deviceScaleFactor: 1, mobile: false }); await p.soon(`\`\${term.size.rows} \${term.size.cols}\` !== '${size}'`)
    await sleep(200); await enter(p, 'clear; stty size')
    ok(`${who}: also a new one`, await p.shows(await p.run('return `${term.size.rows} ${term.size.cols}`')))
    ok(`${who}: options count`, await p.run('return [term.theme.base, document.title].join()') === `${0x102030},Fixed`, await p.run('return [term.theme.base, document.title].join()'))
    await enter(p, 'clear; seq 200000; echo done')
    ok(`${who}: a lot of output arrives whole`, await p.shows('done', 15000) && (await p.rows()).includes('200000'))
    await p.run(`term.write('\\x1b[2J\\x1b[H')`); await enter(p, 'clear; echo alpha beta')
    await p.shows('alpha beta'); const f = await p.run(`let f; for (let i = 0; i < 300 && (!f || f.searching); i++) { f = i ? term.findNext(0) : term.find('al.ha', { pattern: true }); await new Promise((r) => setTimeout(r, 10)) } return f`)
    ok(`${who}: regular expressions work without another file`, f.count > 0 && !f.wrong, f)
    await p.run('term.closeFind()'); await enter(p, 'exit')
    // Some builds of ttyd close without a word, which looks like a lost line: then the page connects again by itself.
    const told = await p.soon(`!document.querySelector('#again').hidden`, 1500)
    if (who !== 'ttyd') ok(`${who}: the end is told`, told)
    if (told) { await p.run('term.focus()'); await p.key('Enter') }
    ok(`${who}: it starts anew, with an empty screen`, await p.soon(`document.querySelector('#again').hidden && !document.querySelector('#note').textContent`) && await p.shows('$') && !(await p.text()).includes('alpha'))
    return p
  }

  // It says what protocol.c of ttyd says.
  // A page around it, whose keyboard is made up.
  const AROUND = `<!doctype html><meta name="viewport" content="width=device-width"><style>body { margin: 0 } header { height: 40px } iframe { display: block; border: 0; width: 100%; height: calc(100vh - 40px) }</style><header></header>
<script>const v = new EventTarget(); Object.defineProperty(window, 'visualViewport', { value: v }); window.keyboard = (high, offsetTop = 0) => { Object.assign(v, { scale: 1, offsetTop, height: innerHeight - high }); v.dispatchEvent(new Event('resize')) }; Object.assign(v, { scale: 1, offsetTop: 0, height: innerHeight })</script><iframe src="./"></iframe>`
  const sockets = [], heard = [], OPTIONS = { theme: { background: '#102030' }, titleFixed: 'Fixed', disableLeaveAlert: true, scrollback: 5, noSuchThing: 1 }
  const web = createServer((q, r) => { const path = new URL(q.url, 'http://x').pathname; if (path === '/base/token') r.end('{"token": "secret"}'); else if (path === '/base/around') r.setHeader('content-type', 'text/html').end(AROUND); else if (path === '/base/') r.setHeader('content-type', 'text/html').end(readFileSync(page)); else { r.statusCode = 404; r.end() } })
  new WebSocketServer({ server: web, handleProtocols: () => 'tty' }).on('connection', (s, q) => {
    let p = null
    sockets.push(s)
    s.on('message', (m) => {
      const sign = String.fromCharCode(m[0]), rest = m.subarray(1).toString()
      heard.push(sign === '0' ? '0' : m.toString())
      if (sign === '{' && !p) {
        const { AuthToken, columns: cols, rows } = JSON.parse(m)
        if (AuthToken !== 'secret') return s.close(1008)
        heard.push(q.url); p = pty.spawn(...shell, { cols, rows, cwd: HOME, env })
        s.send(Buffer.from('1bash (here)')); s.send(Buffer.from(`2${JSON.stringify(OPTIONS)}`))
        p.onData((d) => s.readyState === 1 && s.send(Buffer.from(`0${d}`))); p.onExit(({ exitCode }) => s.close(exitCode ? 1011 : 1000))
      } else if (sign === '0') p.write(rest); else if (sign === '1') { const z = JSON.parse(rest); p.resize(z.columns, z.rows) } else if (sign === '2') p.pause(); else if (sign === '3') p.resume()
    })
    s.on('close', () => p?.kill())
  })
  await new Promise((r) => { web.listen(0, '127.0.0.1', r) })
  let real = null
  try {
    const url = `http://localhost:${web.address().port}/base/`, p = await works('like ttyd', `${url}?arg=x&__proto__=1`)
    ok('the address is passed on', heard.includes('/base/ws?arg=x&__proto__=1'), heard.slice(0, 3))
    heard.length = 0; sockets.at(-1).send(Buffer.from(`0${'a flood\r\n'.repeat(400000)}`))
    for (let i = 0; i < 200 && !heard.includes('3'); i++) await sleep(50)
    ok('a flood is slowed down and goes on', heard.join('').replace(/[^23]/g, '') === '23', heard.slice(0, 9))
    await enter(p, 'clear; echo after'); ok('and what comes later is shown', await p.shows('after'))
    // The line breaks.
    const before = sockets.length
    await enter(p, 'echo before'); await p.shows('before'); sockets.at(-1).terminate()
    ok('a broken line comes back by itself, once', await p.soon(`document.querySelector('#note').textContent === ''`, 4000) && await p.shows('$') && (await sleep(1500), sockets.length === before + 1), sockets.length - before)

    // A phone
    const f = await browser.open(url, { width: 390, height: 760, scale: 2, touch: true }); pages.push(f); await f.until(`window.term?.painter && document.querySelector('#note').textContent === ''`)
    await f.shows('$'); await f.tap(await f.middle('#term')); await f.type('cat -v'); await f.key('Enter'); await sleep(300)
    for (const label of ['esc', '⇧tab', '↑']) await f.button(label)
    await f.button('ctrl'); ok('ctrl shows that it is held', await f.run(`return document.querySelector('#ctrl').getAttribute('aria-pressed')`) === 'true'); await f.type('b')
    ok('the keys below the text work', await f.soon(`/\\^\\[.*\\^\\[\\[Z.*\\^\\[\\[A.*\\^B/.test(term.debug.rowText(1))`), await f.text())
    ok('nothing is wider than the screen', await f.run('return document.documentElement.scrollWidth <= innerWidth'))

    // In the frame of a page of the same site, as in Home Assistant.
    const g = await browser.open(`${url}around`, { width: 390, height: 760, scale: 2, touch: true }); pages.push(g)
    const inside = `const w = document.querySelector('iframe').contentWindow, m = w.document.querySelector('main')`, sight = () => g.run(`${inside}, r = m.getBoundingClientRect(); return [r.top, r.bottom, w.term.size.rows]`)
    await g.until(`(() => { ${inside}; return w.term?.painter && w.document.querySelector('#note').textContent === '' })()`)
    const [, , tall] = await sight(); await g.run('keyboard(300)'); await g.soon(`(() => { ${inside}; return w.term.size.rows < ${tall} })()`)
    let r = await sight(); ok("in a frame it ends above the phone's keyboard", r[0] === 0 && r[1] === 420 && r[2] < tall, [tall, r])
    await g.run('keyboard(300, 100)'); r = await sight(); ok('also where the page around it has been moved', r[0] === 60 && r[1] === 520, r)
    await g.run('keyboard(0)'); await g.soon(`(() => { ${inside}; return w.term.size.rows === ${tall} })()`); r = await sight(); ok('and it is whole again without', r[0] === 0 && r[1] === 720 && r[2] === tall, [tall, r])

    // While the address bar is there, Home Assistant's page ends below the screen.
    const frame = (high, more = '') => g.run(`document.querySelector('iframe').style.height = '${high}px'; document.body.style.height = '${more}'; dispatchEvent(new Event('scroll')); await new Promise((r) => setTimeout(r, 300))`)
    await frame(776); r = await sight(); ok('in a frame that ends below the screen, it ends at the screen', r[0] === 0 && r[1] === 720 && r[2] === tall, [tall, r])
    await g.run('scrollTo(0, 56); await new Promise((r) => setTimeout(r, 300))'); r = await sight(); ok('also when that page is moved', r[1] === 776, r)
    // The phone's own bar at the bottom lies over the page. Android's Chrome forgets it when the keyboard is there.
    await g.run(`scrollTo(0, 0); document.querySelector('iframe').style.cssText += 'box-sizing: border-box; padding-bottom: 24px'`); await frame(776); r = await sight(); ok("it ends above the phone's own bar", r[1] === 696, r)
    await g.run('keyboard(300)'); await sleep(300); r = await sight(); ok('and right above the keyboard', r[1] === 420, r)
    await g.run(`Object.defineProperty(document.querySelector('iframe').contentWindow.navigator, 'userAgent', { value: 'Linux; Android 16', configurable: true }); keyboard(300)`); await sleep(300); r = await sight(); ok("where Chrome on Android says it is, less that bar", r[1] === 396, r)
    await g.run(`keyboard(0); document.querySelector('iframe').style.paddingBottom = ''`)
    await frame(776, '3000px'); r = await sight(); ok('but not in a page to scroll through', r[1] === 776, r)

    if (!spawnSync('ttyd', ['--version']).error) {
      const spare = listenOn(); const port = await new Promise((r) => { spare.listen(0, '127.0.0.1', () => r(spare.address().port)) }); await new Promise((r) => { spare.close(r) })
      real = spawn('ttyd', ['-W', '-i', '127.0.0.1', '-p', String(port), '-I', page, '-w', HOME, '-t', 'theme={"background": "#102030"}', '-t', 'titleFixed=Fixed', '-t', 'disableLeaveAlert=true', shell[0], ...shell[1]], { env, stdio: 'ignore' })
      for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/token`).then((r) => r.ok, () => false)) break; await sleep(30) }
      await works('ttyd', `http://127.0.0.1:${port}/`)
    } else console.log('    ttyd: only with its stand-in, as ttyd is not installed')
  } finally {
    for (const p of pages) { const errors = p.logs.filter((l) => /THROWN|error/i.test(l) && !/WebSocket/.test(l)); ok('nothing went wrong on the page', !errors.length, errors.slice(0, 4)); await p.close().catch(() => {}) }
    real?.kill(); for (const s of sockets) s.terminate(); web.close(); rmSync(HOME, { recursive: true, force: true })
  }
}
