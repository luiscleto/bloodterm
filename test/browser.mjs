// Chromium, headless, with this computer's graphics card, and what a person does in its pages.
// Its profile is under ~/.cache and is deleted at the end.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const SHIFT = 8, CTRL = 2, ALT = 1
const KEYS = { Enter: 13, Tab: 9, Backspace: 8, Escape: 27, Home: 36, End: 35, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Insert: 45, '-': 189, '=': 187, '1': 49 }

export async function launch({ gpu = true } = {}) {
  const cache = join(homedir(), '.cache/bloodterm-test')
  mkdirSync(cache, { recursive: true })
  const dir = mkdtempSync(join(cache, 'p-')), gone = { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }
  const p = spawn('chromium', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...(gpu ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-unsafe-webgpu'] : ['--disable-features=WebGPU']), 'about:blank'], { detached: true, stdio: ['ignore', 'ignore', 'pipe'] })
  // Also when a test breaks off or its output is cut short.
  process.once('exit', () => { try { process.kill(-p.pid, 'SIGKILL') } catch { return } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); rmSync(dir, gone) })
  const address = await new Promise((ok, no) => { let s = ''; p.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]) }); setTimeout(() => no(Error(`no Chromium: ${s}`)), 15000).unref() })
  const c = new WebSocket(address), wait = new Map(), sessions = new Map()
  await new Promise((r) => { c.onopen = r })
  let id = 0
  c.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (!m.id) return sessions.get(m.sessionId)?.(m)
    const [ok, no] = wait.get(m.id)
    wait.delete(m.id)
    if (m.error) no(Error(m.error.message)); else ok(m.result)
  }
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, [ok, no]); c.send(JSON.stringify({ id, method, params, sessionId })) })
  return {
    pid: p.pid, dir, send,
    // Every page has its own storage and focus, and doesn't notice the others.
    async open(url, { width = 1000, height = 700, scale = 1, touch = false, agent } = {}) {
      const { browserContextId } = await send('Target.createBrowserContext')
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width, height })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), heard = new Map(), logs = []
      sessions.set(sessionId, ({ method, params }) => {
        if (heard.has(method)) heard.get(method)(params)
        else if (method === 'Runtime.exceptionThrown') logs.push(`THROWN ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`)
        else if (method === 'Runtime.consoleAPICalled') logs.push(`${params.type} ${params.args.map((a) => a.value ?? a.description).join(' ')}`)
        else if (method === 'Log.entryAdded') logs.push(`LOG ${params.entry.text}`)
      })
      const cmd = (method, params) => send(method, params, sessionId)
      await Promise.all([cmd('Runtime.enable'), cmd('Log.enable'), cmd('Page.enable'), cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch }),
        cmd('Emulation.setFocusEmulationEnabled', { enabled: true }), touch && cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }), agent && cmd('Emulation.setUserAgentOverride', { userAgent: agent })])
      await cmd('Page.navigate', { url })
      const page = person(cmd, logs)
      return Object.assign(page, { hear: (name, call) => heard.set(name, call), close: () => send('Target.disposeBrowserContext', { browserContextId }) })
    },
    async close() { c.close(); await new Promise((r) => { p.on('exit', r); p.kill() }); rmSync(dir, gone) },
  }
}

// What one can see and do in a page. The page's terminal is `term`.
export function person(cmd, logs) {
  const run = async (code) => {
    const r = await cmd('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'failed')
    return r.result.value
  }
  // Waits until something is true, and says whether it came true in time.
  const soon = async (code, ms = 4000) => { const t0 = Date.now(); for (;;) { if (await run(`return ${code}`).catch(() => false)) return true; if (Date.now() - t0 > ms) return false; await sleep(15) } }
  const until = async (code, ms = 15000) => { if (!await soon(code, ms)) throw Error(`never: ${code}; ${logs.join(' | ')}`) }
  // Everything written has been read and drawn.
  const drawn = () => run('while (term.waiting) await new Promise((r) => setTimeout(r, 5)); await new Promise(requestAnimationFrame); await term.debug.drawNow()')
  const rows = async () => { await drawn(); return run('return Array.from({ length: term.size.rows + 1 }, (_, i) => term.debug.rowText(i).trimEnd())') }
  const text = async () => (await rows()).join('\n').trimEnd()
  const key = async (name, held = 0) => {
    const one = name.length === 1, vk = KEYS[name] ?? name.toUpperCase().charCodeAt(0), e = { key: name, code: one ? `Key${name.toUpperCase()}` : name, windowsVirtualKeyCode: vk, modifiers: held }
    // A plain letter also types itself.
    await cmd('Input.dispatchKeyEvent', one && !held ? { type: 'keyDown', text: name, ...e } : { type: 'rawKeyDown', ...e }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', ...e })
  }
  const mouse = (type, [x, y], more = {}) => cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more })
  const finger = (type, at) => cmd('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] })
  // The middle of a cell of the view.
  const cell = (row, col) => run(`const p = term.debug.pane, r = p.getBoundingClientRect(), v = (n) => parseFloat(getComputedStyle(term.element).getPropertyValue(n)), w = (r.width - 2 * v('--bt-pad-x')) / term.fits.cols, cur = parseFloat(document.querySelector('.bt-cursor').style.width) || w; return [r.x + v('--bt-pad-x') + (${col} + 0.5) * cur - p.scrollLeft, r.y + (${row} + 0.5) * v('--bt-h') - p.scrollTop % v('--bt-h')]`)
  // Where a text is in the view: its last appearance, or the `nth`. `by` columns further on.
  const find = async (what, by = 0) => { const all = await rows(), row = all.findLastIndex((r) => r.includes(what)); if (row < 0) throw Error(`not in view: ${what}\n${all.join('\n')}`); return cell(row, all[row].indexOf(what) + by) }
  const middle = (sel) => run(`const e = document.querySelector(${JSON.stringify(sel)}), r = e.getBoundingClientRect(); return e.hidden ? null : [r.x + r.width / 2, r.y + r.height / 2]`)
  const pair = (type, at, apart) => cmd('Input.dispatchTouchEvent', { type, touchPoints: at ? [-1, 1].map((k) => ({ x: at[0] + k * apart / 2, y: at[1], id: k + 1 })) : [] })
  const tap = async (at) => { await finger('touchStart', at); await finger('touchEnd') }
  const type = (t) => cmd('Input.insertText', { text: t })
  const click = async (at, more) => { await mouse('mousePressed', at, more); await mouse('mouseReleased', at, more) }
  return {
    // What webdriver.mjs can't do in this browser; Chromium lacks nothing.
    lacks: [], cmd, logs, run, soon, until, drawn, rows, text, key, mouse, finger, cell, find, middle, tap, type, click,
    shows: async (what, ms = 4000) => { const t0 = Date.now(); while (!(await text()).includes(what)) if (Date.now() - t0 > ms) return false; return true },
    // Runs a line in the page's shell until it has ended, or until its program is there. Gives what was printed.
    async does(line) {
      const had = await run(`const had = document.activeElement.matches('.bt-typing'); term.focus(); return had`)
      await until(`shell.state === 'line'`); await run('term.write("\\x1b[H\\x1b[2J\\x1b[3J"); shell.input("\\x0c")')
      await type(line); await key('Enter')
      await until(`shell.state !== 'busy' && (shell.state === 'program' || shell.line === '')`)
      if (!had) await run('document.activeElement.blur()')
      return (await text()).split('\n').slice(1, await run(`return shell.state`) === 'line' ? -1 : undefined).join('\n')
    },
    // A button of the page, by its words.
    async button(label, by = tap) {
      const at = await run(`const e = [...document.querySelectorAll('button')].find((e) => e.textContent === ${JSON.stringify(label)} && e.checkVisibility()); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`)
      if (!at) throw Error(`no button "${label}" among ${await run(`return [...document.querySelectorAll('button')].filter((e) => e.checkVisibility()).map((e) => e.textContent).join(', ')`)}`)
      // What has just appeared may still be moving, and a tap right after another touch is no tap.
      await sleep(160)
      await by(at)
    },
    // A swipe on a fixed clock. Waiting for the page's answers would slow the finger down when the
    // page is busy, and with it the glide.
    async swipe([x, y], dx, dy, { steps = 8, every = 12 } = {}) {
      const t0 = performance.now(), all = [finger('touchStart', [x, y])]
      for (let i = 1; i <= steps; i++) { while (performance.now() - t0 < i * every) await sleep(1); all.push(finger('touchMove', [x + dx * i / steps, y + dy * i / steps])) }
      all.push(finger('touchEnd'))
      await Promise.all(all)
    },
    // Until nothing scrolls any more.
    still: () => run(`const p = term.debug.pane, t0 = performance.now(); let was = -1, same = 0; while (same < 8 && performance.now() - t0 < 5000) { same = p.scrollTop === was ? same + 1 : 0; was = p.scrollTop; await new Promise(requestAnimationFrame) }`),
    drag: async (points, more, move = 'mouseMoved') => { await mouse('mousePressed', points[0], more); for (const at of points.slice(1)) await mouse(move, at, more); await mouse('mouseReleased', points.at(-1), more) },
    // Slowly, and at rest before it lets go. In the 300 ms after it Chromium sometimes makes no click
    // of a tap, which is sooner than a finger gets from a handle to a button.
    pull: async (from, to) => { await finger('touchStart', from); for (let i = 1; i <= 8; i++) { await finger('touchMove', [from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8]); await sleep(12) } await sleep(60); await finger('touchEnd'); await sleep(400) },
    // Two fingers, from one distance to another.
    async pinch(at, from, to, meanwhile) { await pair('touchStart', at, from); for (let i = 1; i <= 8; i++) { await pair('touchMove', at, from + (to - from) * i / 8); await sleep(16) } await meanwhile?.(); await pair('touchEnd'); await drawn() },
    hover: ([x, y]) => cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }),
    media: (features = {}) => cmd('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) }),
    async shot(path, clip) { const r = await cmd('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { scale: 1, ...clip } }) }); mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, Buffer.from(r.data, 'base64')) },
    // The colour of a dot on the screen.
    async colour([x, y]) {
      await drawn()
      const r = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1, scale: 1 } }), png = Buffer.from(r.data, 'base64'), parts = []
      for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(png.subarray(i + 8, i + 8 + n)); i += n + 12 }
      // A byte for the filter, then the colour.
      return [...inflateSync(Buffer.concat(parts)).subarray(1, 4)]
    },
  }
}
