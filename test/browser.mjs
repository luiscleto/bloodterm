// Opens a page in Chromium, headless, with this computer's graphics card. Its profile is under
// ~/.cache and is deleted on close.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export async function browse(url, { width = 1000, height = 700, scale = 1, touch = false, gpu = true } = {}) {
  const cache = join(homedir(), '.cache/bloodterm-test')
  mkdirSync(cache, { recursive: true })
  const dir = mkdtempSync(join(cache, 'p-'))
  const p = spawn('chromium', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist',
    ...(gpu ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-unsafe-webgpu'] : ['--disable-features=WebGPU']), `--window-size=${width},${height}`, 'about:blank'], { detached: true, stdio: ['ignore', 'ignore', 'pipe'] })
  // Also when a test breaks off or its output is cut short.
  process.once('exit', () => { try { process.kill(-p.pid, 'SIGKILL') } catch { return } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }) })
  const ws = await new Promise((ok, no) => { let s = ''; p.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]) }); setTimeout(() => no(Error(`no Chromium: ${s}`)), 15000) })
  const port = new URL(ws).port, t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page')
  const c = new WebSocket(t.webSocketDebuggerUrl)
  await new Promise((r) => { c.onopen = r })
  let id = 0
  const wait = new Map(), heard = new Map(), logs = []
  c.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(Error(m.error.message)) : ok(m.result) }
    else if (heard.has(m.method)) heard.get(m.method)(m.params)
    else if (m.method === 'Runtime.exceptionThrown') logs.push(`THROWN ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(`${m.params.type} ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`)
    else if (m.method === 'Log.entryAdded') logs.push(`LOG ${m.params.entry.text}`)
  }
  const cmd = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); c.send(JSON.stringify({ id, method, params })) })
  await cmd('Runtime.enable'); await cmd('Log.enable'); await cmd('Page.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch })
  if (touch) await cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await cmd('Emulation.setFocusEmulationEnabled', { enabled: true })
  await cmd('Page.navigate', { url })
  const run = async (code) => {
    const r = await cmd('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'failed')
    return r.result.value
  }
  const until = async (code, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await run(`return ${code}`).catch(() => false)) return true; await sleep(50) } throw Error(`never: ${code}; ${logs.join(' | ')}`) }
  const point = (type, x, y) => cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  return {
    cmd, run, until, logs, port, hear: (name, call) => heard.set(name, call), pid: p.pid, dir,
    finger: point,
    // A swipe on a fixed clock. Waiting for the page's answers would slow the finger down when the
    // page is busy, and with it the glide.
    async swipe(x, y, dy, { steps = 8, every = 12 } = {}) {
      const t0 = performance.now(), all = [point('touchStart', x, y)]
      for (let i = 1; i <= steps; i++) { while (performance.now() - t0 < i * every) await sleep(1); all.push(point('touchMove', x, y + dy * i / steps)) }
      all.push(point('touchEnd'))
      await Promise.all(all)
    },
    async shot(path, clip) { const r = await cmd('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { scale: 1, ...clip } }) }); mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, Buffer.from(r.data, 'base64')) },
    hover: (x, y) => cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }),
    mouse: (type, x, y, more = {}) => cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more }),
    async key(key, code, vk, modifiers = 0, text) { await cmd('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers, text }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers }) },
    async close() { c.close(); await new Promise((r) => { p.on('exit', r); p.kill() }); rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }) },
  }
}
