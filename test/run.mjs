// Runs the tests in a browser: node test/run.mjs [suite...] [--gpu | --rows]
// All suites of a round share one Chromium and run beside each other, each in a page of its own.
// First with WebGPU; then in a browser without it, what depends on how the text is drawn.
// With --webkit or --firefox: in that browser, what needs no fingers.
import { spawn, spawnSync } from 'node:child_process'
import { launch } from './browser.mjs'
import { launch as launchOther } from './webdriver.mjs'
const words = process.argv.slice(2), only = words.filter((w) => w[0] !== '-')
const kind = ['webkit', 'firefox'].find((k) => words.includes(`--${k}`))
const ROUNDS = (kind ? [
  // Firefox has WebGPU, but on Linux it is off by default.
  ...(kind === 'firefox' ? [{ gpu: true, beside: ['desk', 'look', 'host', 'shell', 'save', 'rest'], alone: ['harm'] }] : []),
  { gpu: false, beside: ['desk', 'look', 'host', 'react', 'xterm', 'shell', 'live', 'save', 'rest'], alone: ['tmux', 'harm'] },
] : [
  // The last ones measure time, end the graphics process or open pages on the live server, whose folders
  // `live` counts. So nothing else runs meanwhile.
  { gpu: true, beside: ['phone', 'games', 'shell', 'desk', 'look', 'host', 'react', 'xterm', 'live', 'save', 'rest'], alone: ['tmux', 'ttyd', 'server', 'harm', 'crash'] },
  { gpu: false, beside: ['phone', 'desk', 'look', 'tmux'], alone: ['harm'] },
]).filter((r) => !(words.includes('--rows') && r.gpu) && !(words.includes('--gpu') && !r.gpu))
// What is tested is web/, so it has to be what src/ gives.
if (spawnSync(process.execPath, [new URL('../build.mjs', import.meta.url).pathname, '--check'], { stdio: 'inherit' }).status) process.exit(1)
for (const name of only) if (!ROUNDS.some((r) => [...r.beside, ...r.alone].includes(name))) { console.error(`There is no suite ${name} ${kind ? `in ${kind}` : 'here'}`); process.exit(1) }
const t0 = Date.now(), failed = []
let checks = 0
// A server on a free port, with a live shell for the suite that needs one.
const server = spawn(process.execPath, [new URL('../demo/serve.mjs', import.meta.url).pathname, '0', '--shell'], { stdio: ['ignore', 'pipe', 'inherit'] })
process.once('exit', () => server.kill())
const live = await new Promise((r) => server.stdout.once('data', (d) => r(String(d).trim()))), base = new URL('/', live).href

for (const { gpu, beside, alone } of ROUNDS) {
  const wants = (names) => names.filter((n) => !only.length || only.includes(n)), draw = gpu ? 'gpu' : 'rows'
  if (!wants([...beside, ...alone]).length) continue
  const browser = await (kind ? launchOther({ kind, gpu }) : launch({ gpu }))
  const suite = async (name) => {
    const from = Date.now(), pages = [], say = (what, more) => { failed.push(`${name} ${draw}`); console.log(`BAD ${name} ${draw}: ${what}  ${typeof more === 'string' ? more : JSON.stringify(more) ?? ''}`.slice(0, 1500)) }
    const ok = (what, yes, more) => { checks++; if (!yes) say(what, more); else if (words.includes('--all')) console.log(`ok  ${name} ${draw}: ${what}`) }
    const open = async (path, size) => { const p = await browser.open(new URL(path, base).href, size); pages.push(p); await p.until(`window.ready && (!window.term || term.painter === '${draw}' || ${/draw=/.test(path)})`); return p }
    const limit = setTimeout(() => { say('took longer than a minute'); process.exit(1) }, 60000)
    try { await (await import(`./${name}.mjs`)).default({ open, ok, draw, live, base, browser }) } catch (e) { say('it broke off', String(e.stack).slice(0, 1300)) }
    clearTimeout(limit)
    for (const p of pages) { await p.collect?.(); const errors = p.logs.filter((l) => /THROWN|error|WebGPU/i.test(l) && !p.expects?.test(l)); ok('nothing went wrong on the page', !errors.length, errors.slice(0, 4)); await p.close().catch(() => {}) }
    console.log(`    ${name} ${draw}: ${((Date.now() - from) / 1000).toFixed(1)} s`)
  }
  await Promise.all(wants(beside).map(suite))
  for (const name of wants(alone)) await suite(name)
  await browser.close()
}
server.kill()
await new Promise((r) => { server.on('exit', r) })
console.log(failed.length ? `failed: ${[...new Set(failed)].join(', ')}` : `all right: ${checks} checks in ${((Date.now() - t0) / 1000).toFixed(0)} s`)
process.exit(failed.length ? 1 : 0)
