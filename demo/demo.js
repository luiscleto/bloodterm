import { openTerminal } from '../web/terminal.js'
import { css, fromGhostty } from '../web/theme.js'
import { THEMES } from '../web/themes.js'
import { SAMPLES, log } from './samples.js'

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search)
const decoder = new TextDecoder()
let now = {}, count = 9990, name = query.get('show') ?? 'welcome', shell = null, resizeShell = null
const note = (text) => { $('note').textContent = text }

const term = await openTerminal($('term'), {
  painter: query.get('draw') ?? 'auto', fontSize: Number(query.get('size')) || 14, theme: THEMES[query.get('theme')], paddingX: innerWidth < 500 ? 10 : 18, paddingY: innerWidth < 500 ? 6 : 14,
  onData(bytes) { if (shell) shell(bytes); else now.input?.(decoder.decode(bytes)) },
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
window.term = term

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
  now = await SAMPLES[next][1](term)
}
for (const [k, [label]] of Object.entries(SAMPLES)) $('sample').add(new Option(label, k))
if (query.get('key')) $('sample').add(new Option('Live shell in a throwaway folder', 'shell'))
$('sample').onchange = () => show($('sample').value)
$('painter').onchange = async () => { const got = await term.usePainter($('painter').value); if (got !== $('painter').value) note('This browser has no WebGPU here, so page text is used.'); $('painter').value = got }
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
$('theme').onchange = () => { const v = $('theme').value; term.setTheme(v === 'auto' ? { dark: THEMES.Blood, light: THEMES['Blood Light'] } : THEMES[v]); dressPage(); if (name === 'welcome') show(name) }
// A theme file of Ghostty can be dropped onto the page.
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { term.setTheme(fromGhostty(await f.text(), f.name)); dressPage() } })
dressPage()
$('smaller').onclick = () => { size = Math.max(8, size - 1); term.setOptions({ fontSize: size }) }
$('bigger').onclick = () => { size = Math.min(32, size + 1); term.setOptions({ fontSize: size }) }
let size = Number(query.get('size')) || 14
$('flow').checked = query.get('flow') === '1'
const step = () => {
  requestAnimationFrame(step)
  if (now.tick) { if ((frames++ & 1) === 0) now.tick() } else if ($('flow').checked && name === 'log') { term.write(log(2, count)); count += 2 }
}
let frames = 0
const showHeld = (bits) => document.querySelectorAll('[data-held]').forEach((b) => b.setAttribute('aria-pressed', String(!!(bits & b.dataset.held))))
document.querySelectorAll('nav button').forEach((b) => {
  // Keeps the keyboard open.
  b.addEventListener('pointerdown', (e) => e.preventDefault())
  b.addEventListener('mousedown', (e) => e.preventDefault())
  b.onclick = () => { if (b.dataset.key) term.key(b.dataset.key); else term.holdModifiers(term.modifiers ^ Number(b.dataset.held)) }
})
$('sample').value = name
await show(name)
$('painter').value = term.painter
if (term.painter === 'rows' && query.get('draw') !== 'rows') note('This browser has no WebGPU here, so page text is used.')
requestAnimationFrame(step)
window.ready = true
