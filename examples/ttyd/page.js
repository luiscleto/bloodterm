// A page for ttyd (https://github.com/tsl0922/ttyd): node build.mjs makes one file of it, for `ttyd --index`.
// ttyd's messages begin with a sign. From the page: { the first one, 0 typed, 1 size, 2 pause, 3 go on.
// From ttyd: 0 output, 1 the command's name, 2 what was given with `ttyd -t name=value`.
import '../../web/inline.js'
import { openTerminal } from '../../web/terminal.js'
import { fromXterm } from '../../web/theme.js'

const $ = (id) => document.getElementById(id), text = new TextEncoder(), words = new TextDecoder()
const FIRST_PAUSE = 500, LONGEST_PAUSE = 15000, // ms between attempts
  LASTED = 10000, // ms after which a connection counts as a good one
  MUCH = 1 << 20, LITTLE = 1 << 17 // bytes that wait to be shown, when ttyd has to pause and may go on

let socket = null, token = '', title = '', fixedTitle = '', shown = '', ended = false, leaves = false, reconnects = true, closes = false, pause = FIRST_PAUSE, tries = 0, timer
const open = () => socket?.readyState === WebSocket.OPEN
const send = (sign, data = '') => {
  if (!open()) return
  const rest = typeof data === 'string' ? text.encode(data) : data, all = new Uint8Array(rest.length + 1)
  all[0] = sign.charCodeAt(0)
  all.set(rest, 1)
  socket.send(all)
}
const size = ({ cols, rows }) => ({ columns: cols, rows })
const setTitle = () => { document.title = fixedTitle || (shown ? `${shown} | ${title}` : title) || 'Terminal' }
const say = (note) => { $('note').textContent = note }

// Like ttyd's own page, for scripts of the person who runs it.
const term = window.term = await openTerminal($('term'), {
  onData: (bytes) => send('0', bytes),
  onSize: (now) => send('1', JSON.stringify(size(now))),
  onTitle: (now) => { shown = now; setTitle() },
  onModifiers: (bits) => $('ctrl').setAttribute('aria-pressed', String(!!(bits & 4))),
})

// The options of ttyd's own page, as far as they mean something here. xterm.js's names, as ttyd has them.
const number = (n) => Number(n) || undefined, yes = (v) => v === true || v === 'true' || v === '1'
const TAKEN = {
  fontSize: (v) => ({ fontSize: number(v) }), fontFamily: (fontFamily) => ({ fontFamily: fontFamily || undefined }), lineHeight: (v) => ({ lineHeight: number(v) }), letterSpacing: (v) => ({ letterSpacing: number(v) }),
  cursorStyle: (v) => ({ cursorStyle: ['block', 'underline', 'bar'].includes(v) ? v : undefined }), cursorBlink: (v) => ({ cursorBlink: yes(v) }), minimumContrastRatio: (v) => ({ minimumContrast: number(v) }), disableStdin: (v) => ({ readOnly: yes(v) }),
  theme: (v) => { try { return { theme: fromXterm(typeof v === 'string' ? JSON.parse(v) : v) } } catch { return {} } },
}
const ITS_OWN = {
  disableLeaveAlert: (v) => { leaves = yes(v) }, disableReconnect: (v) => { reconnects = !yes(v) },
  closeOnDisconnect: (v) => { closes = yes(v); if (closes) reconnects = false },
  titleFixed: (v) => { fixedTitle = String(v ?? ''); setTitle() },
}
function choose(given) {
  const all = {}
  for (const [name, v] of Object.entries({ ...given, ...Object.fromEntries(new URLSearchParams(location.search)) })) {
    if (Object.hasOwn(ITS_OWN, name)) ITS_OWN[name](v)
    if (Object.hasOwn(TAKEN, name)) Object.assign(all, TAKEN[name](v))
  }
  try { term.setOptions(all) } catch (e) { console.warn(`ttyd's options: ${e.message}`) }
  const { ink, base, accent } = term.theme, { style } = document.documentElement
  for (const [name, c] of Object.entries({ ink, base, accent })) style.setProperty(`--${name}`, `#${c.toString(16).padStart(6, '0')}`)
}

const at = location.pathname.replace(/\/+$/, '')
async function connect() {
  clearTimeout(timer)
  const mineIs = ++tries
  ended = false
  $('again').hidden = true
  const old = socket
  socket = null
  old?.close()
  try { token = (await (await fetch(`${at}/token`)).json()).token } catch { if (mineIs === tries) lost(pause); return }
  // Something else has asked for a connection meanwhile.
  if (mineIs !== tries) return
  const mine = socket = new WebSocket(`${location.origin.replace('http', 'ws')}${at}/ws${location.search}`, ['tty']), start = Date.now()
  mine.binaryType = 'arraybuffer'
  let paused = false, first = true
  const slow = () => {
    if (mine !== socket) return
    if (!paused && term.waiting > MUCH) { paused = true; send('2') }
    if (paused && term.waiting < LITTLE) { paused = false; send('3') }
  }
  mine.onopen = () => { mine.send(text.encode(JSON.stringify({ AuthToken: token, ...size(term.size) }))); say('') }
  mine.onmessage = ({ data }) => {
    if (mine !== socket) return
    const bytes = new Uint8Array(data), rest = bytes.subarray(1)
    switch (String.fromCharCode(bytes[0])) {
      // Every connection starts the command anew, so what an earlier one left is gone.
      case '0': if (first) { first = false; term.write('\x1bc') } term.write(rest, slow); slow(); break
      case '1': title = words.decode(rest); setTitle(); break
      case '2': try { choose(JSON.parse(words.decode(rest))) } catch { /* None then. */ } break
    }
  }
  mine.onclose = ({ code }) => {
    if (mine !== socket) return
    if (Date.now() - start > LASTED) pause = FIRST_PAUSE
    // 1000 says that the command ended well.
    if (code !== 1000 && reconnects) return lost(pause)
    ended = true
    say('The session has ended')
    $('again').hidden = false
    if (closes) close()
  }
}
function lost(ms) {
  say('Connecting again …')
  pause = Math.min(pause * 2, LONGEST_PAUSE)
  timer = setTimeout(look, ms)
}
// A phone cuts the line of a page that nobody looks at. It comes back when somebody does.
function look() { if (!document.hidden && !ended && (!socket || socket.readyState === WebSocket.CLOSED)) connect() }
document.addEventListener('visibilitychange', look)
addEventListener('online', look)
addEventListener('beforeunload', (e) => { if (!leaves && open()) e.preventDefault() })

$('again').onclick = () => { connect(); term.focus() }
$('term').addEventListener('keydown', (e) => { if (ended && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); connect() } }, true)
for (const b of document.querySelectorAll('nav button')) {
  // The phone's keyboard stays as it is, open or closed.
  for (const kind of ['pointerdown', 'mousedown']) b.addEventListener(kind, (e) => e.preventDefault())
  b.onclick = () => { if (b.dataset.key) term.key(b.dataset.key, Number(b.dataset.held ?? 0)); else term.holdModifiers(term.modifiers ^ 4) }
}
// ttyd's page copies what the mouse has selected.
let byMouse = false
$('term').addEventListener('mousedown', () => { byMouse = true })
addEventListener('mouseup', () => { if (byMouse && term.state.selected) void term.copy(); byMouse = false })
// Safari lays its keyboard over the page instead of making it smaller, and so does every phone if the page is
// in another one's frame. Such a frame may also end behind the browser's address bar, as Home Assistant's does.
// Only the outermost page knows what is in sight. One of another site doesn't say.
let outer = window
try { if (window.top.document) outer = window.top } catch { /* Another site's. */ }
const seen = outer.visualViewport, { style: fits } = document.querySelector('main')
const BAR = 150 // px, more than an address bar: a page that scrolls further is one to scroll through
// What the page around this one keeps clear at the bottom, for the phone's own bar. Chrome on Android leaves it
// out of what the keyboard covers, so there it counts then too.
let clear = 0
function fit() {
  if (seen.scale !== 1) return
  if (outer === window) scrollTo(0, 0)
  let y = 0, below = 0
  for (let w = window; w !== outer; w = w.parent) {
    const { paddingTop, paddingBottom } = w.parent.getComputedStyle(w.frameElement)
    y += w.frameElement.getBoundingClientRect().top + parseFloat(paddingTop)
    below += parseFloat(paddingBottom)
  }
  const keyboard = seen.height < outer.innerHeight - 1
  if (!keyboard) clear = below
  const end = seen.offsetTop + seen.height - y - (!keyboard || /Android/.test(navigator.userAgent) ? clear : 0)
  const from = Math.max(0, seen.offsetTop - y), high = Math.min(innerHeight, end) - from, fills = outer !== window && outer.document.documentElement.scrollHeight - outer.innerHeight < BAR
  const covered = (keyboard || fills) && high > 99 && high < innerHeight - 1
  fits.height = covered ? `${high}px` : ''
  fits.marginTop = covered && from ? `${from}px` : ''
}
for (const kind of ['resize', 'scroll']) { seen.addEventListener(kind, fit); if (outer !== window) outer.addEventListener(kind, fit) }
addEventListener('resize', fit)
fit()
if (matchMedia('(hover: hover) and (pointer: fine)').matches) term.focus()
connect()
