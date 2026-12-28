// WebKit (as in Safari) and Firefox, for the same suites as Chromium. They are driven by WebDriver,
// in a sway without a screen. A page has the interface of browser.mjs, without fingers.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { ALT, CTRL, SHIFT, person, sleep } from './browser.mjs'

const KEYS = { Enter: '\ue007', Tab: '\ue004', Backspace: '\ue003', Escape: '\ue00c', Home: '\ue011', End: '\ue010', ArrowLeft: '\ue012', ArrowUp: '\ue013', ArrowRight: '\ue014', ArrowDown: '\ue015', Insert: '\ue016' }
const HELD = [[CTRL, '\ue009'], [SHIFT, '\ue008'], [ALT, '\ue00a']], BUTTONS = { left: 0, middle: 1, right: 2 }
// `lacks` is what a browser doesn't do when it is driven: `clicks` counts them, `focus` is that of
// the window, `pinch` a wheel with Ctrl, `media` what the system prefers, `touch` fingers. After a `menu` of its
// own, WebKit's driver loses the Shift key and the mouse. `insert` pastes and copies with that key.
const BROWSERS = {
  webkit: { lacks: ['memory', 'insert', 'clicks', 'focus', 'pinch', 'media', 'menu', 'touch'], driver: 'WebKitWebDriver', args: (port) => [`--port=${port}`], wants: (dir) => ({ 'webkitgtk:browserOptions': { binary: '/usr/lib/webkit2gtk-4.1/MiniBrowser', args: ['--automation', `--user-script-at-start=${join(dir, 'hear.js')}`] } }) },
  firefox: { lacks: ['memory', 'media', 'touch'], driver: 'geckodriver', args: (port, other, dir) => ['--port', port, '--websocket-port', other, '--profile-root', dir], wants: (dir, gpu) => ({ webSocketUrl: true, 'moz:firefoxOptions': { prefs: { 'browser.shell.checkDefaultBrowser': false, 'dom.webgpu.enabled': gpu } } }) },
}
// What goes wrong on the page. Firefox reports it itself.
const HEAR = `window.heard = []; addEventListener('error', (e) => heard.push('THROWN ' + (e.error?.stack || e.message))); addEventListener('unhandledrejection', (e) => heard.push('THROWN ' + (e.reason?.stack || e.reason)));
for (const k of ['warn', 'error']) { const f = console[k]; console[k] = (...a) => { heard.push(k + ' ' + a.map((x) => x?.message ?? x).join(' ')); f.apply(console, a) } }`

const freePort = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) }) })

// Cuts a piece out of a PNG of 8 bits a colour.
function cut(png, { x, y, width, height }) {
  const parts = [], w = png.readUInt32BE(16), step = png[25] === 6 ? 4 : 3
  for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(png.subarray(i + 8, i + 8 + n)); i += n + 12 }
  const d = inflateSync(Buffer.concat(parts)), row = w * step, out = Buffer.alloc(height * (width * step + 1))
  let up = Buffer.alloc(row)
  for (let r = 0; r < Math.min(d.length / (row + 1), y + height); r++) {
    const kind = d[r * (row + 1)], line = d.subarray(r * (row + 1) + 1, (r + 1) * (row + 1))
    for (let i = 0; i < row; i++) {
      const a = i < step ? 0 : line[i - step], b = up[i], c = i < step ? 0 : up[i - step], p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
      line[i] += [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind]
    }
    if (r >= y) line.copy(out, (r - y) * (width * step + 1) + 1, x * step, (x + width) * step)
    up = line
  }
  const chunk = (name, data) => { const b = Buffer.concat([Buffer.from(name), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]) }
  const head = Buffer.from(png.subarray(16, 29)); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4)
  return Buffer.concat([png.subarray(0, 8), chunk('IHDR', head), chunk('IDAT', deflateSync(out)), chunk('IEND', Buffer.alloc(0))])
}

export async function launch({ kind = 'webkit', gpu = false } = {}) {
  const { driver, args, wants, lacks } = BROWSERS[kind], cache = join(homedir(), '.cache/bloodterm-test')
  mkdirSync(cache, { recursive: true })
  process.setMaxListeners(30)
  const pages = new Set()
  return {
    dir: cache, lacks,
    // Every page is a browser of its own, with its own display.
    async open(url, { width = 1000, height = 700, touch = false } = {}) {
      if (touch) throw Error(`${kind} has no fingers here`)
      const dir = mkdtempSync(join(cache, 'w-')), run = mkdtempSync(join(process.env.XDG_RUNTIME_DIR ?? tmpdir(), 'bt-')), kids = []
      let log = '', gone = false
      const start = (name, a, env) => { const p = spawn(name, a, { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { log = (log + d).slice(-4000) }); p.on('error', (e) => { log += e }); kids.push(p) }
      const end = () => { if (gone) return; gone = true; for (const p of kids.reverse()) try { process.kill(-p.pid, 'SIGKILL') } catch { /* it has ended */ } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); for (const d of [dir, run]) rmSync(d, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }) }
      process.once('exit', end); pages.add(end)
      // Sway gives its only window all of the screen. The bar of the browser comes on top.
      writeFileSync(join(dir, 'sway'), `output HEADLESS-1 resolution ${width}x${height + 100}\ndefault_border none\n`); writeFileSync(join(dir, 'hear.js'), HEAR)
      const env = { PATH: process.env.PATH, HOME: dir, LANG: 'en_US.UTF-8', XDG_RUNTIME_DIR: run, XDG_CONFIG_HOME: join(dir, 'config'), XDG_CACHE_HOME: join(dir, 'cache'), XDG_DATA_HOME: join(dir, 'data') }
      start('sway', ['-c', join(dir, 'sway')], { ...env, WLR_BACKENDS: 'headless', WLR_LIBINPUT_NO_DEVICES: '1' })
      let display
      for (let i = 0; !(display = readdirSync(run).find((f) => /^wayland-\d+$/.test(f))); i++) { if (i > 100) throw Error(`no display: ${log}`); await sleep(50) }
      const port = await freePort()
      start(driver, args(port, await freePort(), dir).map(String), { ...env, WAYLAND_DISPLAY: display, GDK_BACKEND: 'wayland', MOZ_ENABLE_WAYLAND: '1' })
      const ask = async (method, path, body) => {
        const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, ...(body && { headers: { 'Content-Type': 'application/json' }, body: new TextEncoder().encode(JSON.stringify(body)) }) }), { value } = await r.json()
        if (!r.ok) throw Error(`${value.error}: ${value.message}`)
        return value
      }
      for (let i = 0; ; i++) try { await ask('GET', '/status'); break } catch (e) { if (i > 100) throw Error(`no driver: ${e.message} ${log}`); await sleep(50) }
      const { sessionId, capabilities } = await ask('POST', '/session', { capabilities: { alwaysMatch: wants(dir, gpu) } }).catch((e) => { throw Error(`${e.message}\n${log}`) }), at = `/session/${sessionId}`
      const act = (...actions) => ask('POST', `${at}/actions`, { actions })
      const keys = (type, values) => values.map((value) => ({ type, value })), heldBy = (bits) => HELD.filter(([b]) => bits & b).map(([, v]) => v)
      // Held keys come and go with what they are held for. Otherwise WebKit forgets what Shift does.
      const typed = (values, bits = 0) => act({ type: 'key', id: 'keys', actions: [...keys('keyDown', heldBy(bits)), ...values.flatMap((v) => [...keys('keyDown', [v]), ...keys('keyUp', [v])]), ...keys('keyUp', heldBy(bits).reverse())] })
      const withHeld = async (bits = 0, call) => {
        const held = heldBy(bits), press = (type, all) => held.length && act({ type: 'key', id: 'keys', actions: keys(type, all) })
        await press('keyDown', held)
        try { await call() } finally { await press('keyUp', held.toReversed()) }
      }
      const run_ = async (expression) => {
        const r = await ask('POST', `${at}/execute/async`, { script: `const end = arguments[0]; (${expression}).then((v) => end({ v: JSON.stringify(v) }), (e) => end({ e: e + '\\n' + e?.stack }))`, args: [] })
        return r.e ? { exceptionDetails: { exception: { description: r.e } } } : { result: { value: r.v === undefined || r.v === null ? undefined : JSON.parse(r.v) } }
      }
      // The browser counts clicks itself. In Firefox a move starts the count anew, even to the same place.
      let mouseAt = ''
      const mouse = ([x, y], what, { button = 'left', modifiers = 0 } = {}) => {
        const to = { x: Math.round(x), y: Math.round(y) }, moves = mouseAt !== (mouseAt = `${to.x} ${to.y}`)
        return withHeld(modifiers, () => act({ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [...(moves ? [{ type: 'pointerMove', duration: 0, ...to }] : []), ...what.map((type) => ({ type, button: BUTTONS[button] }))] }))
      }
      // All clicks of a double or triple click at once, or Firefox loses count.
      const click = async ([x, y], { clickCount = 1, ...more } = {}) => { if (clickCount > 1) await mouse([x + 2, y], []); await mouse([x, y], Array(clickCount).fill(['pointerDown', 'pointerUp']).flat(), more) }
      const does = {
        'Runtime.evaluate': ({ expression }) => run_(expression),
        'Page.navigate': (p) => ask('POST', `${at}/url`, p),
        'Emulation.setDeviceMetricsOverride': (size) => resize(size),
        'Page.captureScreenshot': async ({ clip }) => { const data = await ask('GET', `${at}/screenshot`); return { data: clip ? cut(Buffer.from(data, 'base64'), Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.round(clip[k])]))).toString('base64') : data } },
        'Input.dispatchMouseEvent': ({ type, x, y, deltaX, deltaY, ...more }) => type === 'mouseWheel'
          ? withHeld(more.modifiers, () => act({ type: 'wheel', id: 'wheel', actions: [{ type: 'scroll', x: Math.round(x), y: Math.round(y), deltaX, deltaY }] }))
          : mouse([x, y], { mousePressed: ['pointerDown'], mouseReleased: ['pointerUp'], mouseMoved: [] }[type], more),
        'Input.dispatchKeyEvent': ({ type, key, modifiers = 0 }) => type === 'keyUp' ? undefined : typed([KEYS[key] ?? key], modifiers),
        'Input.insertText': ({ text }) => typed([...text].map((c) => (c === '\n' ? KEYS.Enter : c))),
      }
      const cmd = async (method, params) => { if (!does[method]) throw Error(`${kind} can't do ${method}`); return does[method](params) }
      const logs = [], page = person(cmd, logs)
      if (capabilities.webSocketUrl) {
        const events = new WebSocket(capabilities.webSocketUrl)
        await new Promise((ok, no) => {
          events.onopen = () => events.send(JSON.stringify({ id: 1, method: 'session.subscribe', params: { events: ['log.entryAdded'] } })); events.onerror = no
          events.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) ok(); else if (['warn', 'error'].includes(m.params.level)) logs.push(`${m.params.type === 'javascript' ? 'THROWN' : m.params.level} ${m.params.text}`) }
        })
      }
      await cmd('Page.navigate', { url: 'about:blank' })
      // The bar of the browser is as high as what the page got less than the screen.
      const bar = height + 100 - await page.run('return innerHeight')
      const resize = async (size) => {
        await new Promise((r) => { const p = spawn('swaymsg', ['-s', join(run, readdirSync(run).find((f) => f.startsWith('sway-ipc'))), `output HEADLESS-1 resolution ${size.width}x${size.height + bar}`], { stdio: 'ignore' }); p.on('exit', r) })
        if (!await page.soon(`innerHeight === ${size.height} && innerWidth === ${size.width}`)) throw Error(`the page is ${await page.run('return [innerWidth, innerHeight].join()')}`)
      }
      await resize({ width, height })
      await cmd('Page.navigate', { url })
      return Object.assign(page, { lacks, click, hear: () => {}, collect: async () => { logs.push(...await page.run('return window.heard ?? []').catch(() => [])) }, close: async () => { end(); pages.delete(end) } })
    },
    async close() { for (const end of pages) end() },
  }
}
