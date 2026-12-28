import { css, fromGhostty } from '../web/theme.js'
import { THEMES } from '../web/themes.js'
import { liveShell } from './live.js'
import { shell as pretend } from './shell.js'

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search), narrow = innerWidth < 500
const note = (text) => { $('note').textContent = text }
// What answers the terminal: the pretended shell or a live one. { input, size, tick, chips }
let now = {}, size = Number(query.get('size')) || 14

// Runs only while something moves, about 30 times a second on any screen.
let awake = false, last = 0
const step = (time) => {
  if (!now.tick) { awake = false; return }
  requestAnimationFrame(step)
  if (time - last > 30) { last = time; now.tick() }
}
const wake = () => { if (!awake) { awake = true; requestAnimationFrame(step) } }

const decoder = new TextDecoder()
// Only a real shell can run tmux.
const { openTerminal } = await import(query.get('key') ? '../web/tmux.js' : '../web/terminal.js')
const term = await openTerminal($('term'), {
  painter: query.get('draw') ?? 'auto', fontSize: size, theme: THEMES[query.get('theme')], paddingX: narrow ? 10 : 18, paddingY: narrow ? 6 : 14,
  onData(bytes) { now.input?.(decoder.decode(bytes)); wake() },
  onSize: (s) => now.size?.(s), onFontSize: (px) => { size = px },
  onCopy: (text) => note(`Copied ${[...text].length} characters.`),
  onModifiers: (bits) => document.querySelectorAll('[data-held]').forEach((b) => b.setAttribute('aria-pressed', String(!!(bits & b.dataset.held)))),
  onNotify: ({ title, body }) => note([title, body].filter(Boolean).join(': ')),
  onProgress: ({ state, percent }) => { document.title = state === 'none' ? 'bloodterm' : `${percent ?? '…'}% bloodterm` },
  onTitle: (t) => { document.title = t || 'bloodterm' },
  onPainter: (name) => { $('painter').value = name },
  // A host can add links of its own. Here: files with a line, which only this page would know how to open.
  findLinks: (line) => [...line.matchAll(/[\w./-]+\.\w+:\d+(:\d+)?/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, uri: `file ${m[0]}` })),
  onLink(uri) { if (uri.startsWith('file ')) note(`This would open ${uri.slice(5)}.`); else window.open(uri, '_blank', 'noopener,noreferrer') },
})

// ---- Around the terminal
// The page takes the theme's colours too.
const dressPage = () => {
  const { base, ink, accent, isDark } = term.theme, root = document.documentElement
  for (const [k, v] of Object.entries({ base, ink, accent })) root.style.setProperty(`--${k}`, css(v))
  root.classList.toggle('light', !isDark)
  document.querySelector('meta[name=theme-color]').content = css(base)
}
const setTheme = (v) => { $('theme').value = v; term.setTheme(v === 'auto' ? { dark: THEMES.Blood, light: THEMES['Blood Light'] } : THEMES[v]); dressPage() }
const usePainter = async (want) => { const got = await term.usePainter(want); $('painter').value = got; if (got !== want) note('This browser has no WebGPU here, so page text is used.'); return got }
const resizeText = (by) => { size = Math.max(8, Math.min(32, size + by)); term.setOptions({ fontSize: size }) }
for (const k of Object.keys(THEMES)) $('theme').add(new Option(k, k))
$('theme').add(new Option('As the system', 'auto'))
$('theme').value = query.get('theme') ?? 'Blood'
$('theme').onchange = () => setTheme($('theme').value)
$('painter').value = term.painter
$('painter').onchange = () => usePainter($('painter').value)
$('smaller').onclick = () => resizeText(-1)
$('bigger').onclick = () => resizeText(1)
$('search').onclick = () => term.openFind()
$('tell').onclick = () => $('about').showModal()
// A click beside it closes it too.
$('about').onclick = (e) => { if (e.target === $('about') && e.detail) { const r = $('about').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('about').close() } }
$('more').onclick = () => { const on = $('options').hidden; $('options').hidden = !on; $('more').setAttribute('aria-expanded', String(on)) }
// A theme file of Ghostty can be dropped onto the page.
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { term.setTheme(fromGhostty(await f.text(), f.name)); dressPage() } })
dressPage()

// ---- Buttons for fingers
// Keeps the phone's keyboard as it is: open or closed.
const staysPut = (b) => { for (const kind of ['pointerdown', 'mousedown']) b.addEventListener(kind, (e) => e.preventDefault()) }
document.querySelectorAll('nav button').forEach((b) => {
  staysPut(b)
  b.onclick = () => { if (b.dataset.key) term.key(b.dataset.key); else term.holdModifiers(term.modifiers ^ Number(b.dataset.held)) }
})
let shown = ''
const showChips = () => {
  const chips = now.chips?.() ?? [], labels = JSON.stringify(chips.map(([l]) => l)), row = $('chips')
  row.hidden = !now.chips
  if (labels === shown) return
  shown = labels
  row.replaceChildren(...chips.map(([label]) => {
    const b = document.createElement('button')
    b.textContent = label
    staysPut(b)
    b.onclick = () => {
      // What a keyboard is still composing counts, and can change what the buttons say.
      term.type('')
      const all = now.chips?.() ?? []
      ;(all.find(([l]) => l === label) ?? all[0])?.[1]()
      showChips(); wake()
    }
    return b
  }))
  row.scrollLeft = 0
}
// Safari lays its keyboard over the page instead of making it smaller.
const { visualViewport: view } = window
view?.addEventListener('resize', () => { if (view.scale === 1) { document.querySelector('main').style.height = view.height < innerHeight - 1 ? `${view.height}px` : ''; scrollTo(0, 0) } })

// What the pretended shell may ask of the page.
const host = { themes: Object.keys(THEMES), themeNamed: (n) => THEMES[n], theme: () => $('theme').value, setTheme, usePainter, changed: () => { showChips(); wake() } }
now = query.get('key') ? liveShell(term, query.get('key'), note) : pretend(term, host)
showChips()
if (matchMedia('(hover: hover) and (pointer: fine)').matches) term.focus()
// For tests.
Object.assign(window, { term, shell: now, ready: true })
