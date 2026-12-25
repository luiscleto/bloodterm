import { openTerminal } from '../web/terminal.js'
import { css, fromGhostty } from '../web/theme.js'
import { THEMES } from '../web/themes.js'
import { SAMPLES, log } from './samples.js'
import { shell as pretend } from './shell.js'

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search)
const decoder = new TextDecoder()
// `welcome` is the pretended shell; the samples can also be shown alone, and tests do that.
let now = {}, count = 9990, name = query.get('show') ?? 'welcome', shell = null, resizeShell = null
const note = (text) => { $('note').textContent = text }

// Runs only while something moves, about 30 times a second on any screen.
let awake = false, last = 0
const step = (time) => {
  const flows = $('flow').checked && name === 'log'
  if (!now.tick && !flows) { awake = false; return }
  requestAnimationFrame(step)
  if (now.tick) { if (time - last > 30) { last = time; now.tick() } } else { term.write(log(2, count)); count += 2 }
}
const wake = () => { if (!awake) { awake = true; requestAnimationFrame(step) } }

const term = await openTerminal($('term'), {
  painter: query.get('draw') ?? 'auto', fontSize: Number(query.get('size')) || 14, theme: THEMES[query.get('theme')], paddingX: innerWidth < 500 ? 10 : 18, paddingY: innerWidth < 500 ? 6 : 14,
  onData(bytes) { if (shell) shell(bytes); else now.input?.(decoder.decode(bytes)); wake() },
  onSize(size) { if (name === 'shell') resizeShell?.(size); else now.size?.() },
  onCopy: (text) => note(`Copied ${[...text].length} characters.`),
  onModifiers: (bits) => showHeld(bits),
  onNotify: ({ title, body }) => note([title, body].filter(Boolean).join(': ')),
  onProgress: ({ state, percent }) => { document.title = state === 'none' ? 'bloodterm' : `${percent ?? '…'}% bloodterm` },
  // A host can add links of its own. Here: files with a line, which only this page would know how to open.
  findLinks: (line) => [...line.matchAll(/[\w./-]+\.\w+:\d+(:\d+)?/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, uri: `file ${m[0]}` })),
  onLink(uri) { window.opened?.push(uri); if (uri.startsWith('file ')) note(`This would open ${uri.slice(5)}.`); else if (!window.opened) window.open(uri, '_blank', 'noopener,noreferrer') },
  minimumContrast: Number(query.get('contrast')) || 1,
  onTitle: (t) => { document.title = t || 'bloodterm' },
})
// For tests.
window.term = term
window.typed = () => now.line

// Only there when serve.mjs was started with --shell, and only with its key.
const openShell = async () => {
  const key = query.get('key'), { cols, rows } = term.size
  const out = await fetch(`/shell?key=${key}&cols=${cols}&rows=${rows}`), id = out.headers.get('x-shell')
  if (!out.ok) return note('No live shell here.')
  let last = Promise.resolve()
  const post = (path, body) => { last = last.then(() => fetch(`${path}?key=${key}&id=${id}`, { method: 'POST', body })).catch(() => {}) }
  shell = (bytes) => post('/input', bytes)
  resizeShell = (s) => post('/size', `${s.cols} ${s.rows}`)
  // The size can have changed while the shell was being opened.
  if (term.size.cols !== cols || term.size.rows !== rows) resizeShell(term.size)
  for await (const b of out.body) { if (name !== 'shell') return; term.write(b) }
  note('The shell ended.')
}

const show = async (next) => {
  now.stop?.()
  now = {}
  shell = resizeShell = null
  name = next
  count = 9990
  term.write('\x1bc\x1b[3J')
  term.toLatest()
  if (next === 'shell') { void openShell(); return }
  term.setOptions({ touchKeyboard: true })
  now = next === 'welcome' ? pretend(term, host) : await SAMPLES[next][1](term)
  showChips(); wake()
}
$('sample').add(new Option('Shell', 'welcome'))
for (const [k, [label]] of Object.entries(SAMPLES)) $('sample').add(new Option(label, k))
if (query.get('key')) $('sample').add(new Option('Live shell in a throwaway folder', 'shell'))
$('sample').onchange = () => show($('sample').value)
const usePainter = async (want) => { const got = await term.usePainter(want); $('painter').value = got; return got }
$('painter').onchange = async () => { const want = $('painter').value; if (await usePainter(want) !== want) note('This browser has no WebGPU here, so page text is used.') }
$('search').onclick = () => term.openFind()
$('more').onclick = () => { const on = $('options').hidden; $('options').hidden = !on; $('more').setAttribute('aria-expanded', String(on)) }
// The page around it takes the theme's colours too.
const dressPage = () => {
  const { base, ink, accent, isDark } = term.theme, root = document.documentElement
  for (const [k, v] of Object.entries({ base, ink, accent })) root.style.setProperty(`--${k}`, css(v))
  root.classList.toggle('light', !isDark)
  document.querySelector('meta[name=theme-color]').content = css(base)
}
for (const k of Object.keys(THEMES)) $('theme').add(new Option(k, k))
$('theme').add(new Option('As the system', 'auto'))
$('theme').value = query.get('theme') ?? 'Blood'
const setTheme = (v) => { $('theme').value = v; term.setTheme(v === 'auto' ? { dark: THEMES.Blood, light: THEMES['Blood Light'] } : THEMES[v]); dressPage() }
$('theme').onchange = () => setTheme($('theme').value)
// What the pretended shell may ask of the page.
const host = { themes: Object.keys(THEMES), themeNamed: (n) => THEMES[n], theme: () => $('theme').value, setTheme, usePainter, changed: () => { showChips(); wake() } }
// A theme file of Ghostty can be dropped onto the page.
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { term.setTheme(fromGhostty(await f.text(), f.name)); dressPage() } })
dressPage()
$('smaller').onclick = () => { size = Math.max(8, size - 1); term.setOptions({ fontSize: size }) }
$('bigger').onclick = () => { size = Math.min(32, size + 1); term.setOptions({ fontSize: size }) }
let size = Number(query.get('size')) || 14
$('flow').checked = query.get('flow') === '1'
$('flow').onchange = () => wake()
// Keeps the phone's keyboard as it is: open or closed.
const staysPut = (b) => { for (const kind of ['pointerdown', 'mousedown']) b.addEventListener(kind, (e) => e.preventDefault()) }
let shown = ''
const showChips = () => {
  const chips = now.chips?.() ?? [], labels = JSON.stringify(chips.map(([l]) => l)), row = $('chips')
  row.hidden = !now.chips
  if (labels === shown) return
  shown = labels
  row.replaceChildren(...chips.map(([label], i) => {
    const b = document.createElement('button')
    b.textContent = label
    staysPut(b)
    // The same labels can do something else by now.
    b.onclick = () => { now.chips?.()[i]?.[1](); showChips(); wake() }
    return b
  }))
  row.scrollLeft = 0
}
const showHeld = (bits) => document.querySelectorAll('[data-held]').forEach((b) => b.setAttribute('aria-pressed', String(!!(bits & b.dataset.held))))
document.querySelectorAll('nav button').forEach((b) => {
  staysPut(b)
  b.onclick = () => { if (b.dataset.key) term.key(b.dataset.key); else term.holdModifiers(term.modifiers ^ Number(b.dataset.held)) }
})
$('sample').value = name
await show(name)
$('painter').value = term.painter
if (term.painter === 'rows' && query.get('draw') !== 'rows') note('This browser has no WebGPU here, so page text is used.')
// Safari lays its keyboard over the page instead of making it smaller.
const { visualViewport: view } = window
view?.addEventListener('resize', () => { if (view.scale === 1) { document.querySelector('main').style.height = view.height < innerHeight - 1 ? `${view.height}px` : ''; scrollTo(0, 0) } })
if (matchMedia('(hover: hover) and (pointer: fine)').matches) term.focus()
window.ready = true
