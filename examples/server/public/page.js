import { openTerminal } from '/bloodterm/terminal.js'

const $ = (id) => document.getElementById(id), sleep = (ms) => new Promise((r) => { setTimeout(r, ms) })
// Longer than the server's beat: after this much silence the connection is dead.
const SILENCE = 25000, FIRST_PAUSE = 500, LONGEST_PAUSE = 15000
// Every name after the # is a shell of its own.
const name = location.hash.slice(1)
let socket, joined = false, ended = false, sizeIsOurs = true, heard = 0, pause = FIRST_PAUSE, timer

const send = (data) => { if (joined && socket.readyState === WebSocket.OPEN) socket.send(data) }
// What fits here, and what programs may ask about: a cell's size in dots of the screen, and the
// colours. Whoever adds `term.setTheme` calls `tellView` after it.
const view = () => {
  const { width, height } = term.cell, { ink, base, cursor, ansi } = term.theme
  return { ...term.fits, cell: { width: width * devicePixelRatio, height: height * devicePixelRatio }, theme: { ink, base, cursor, ansi } }
}
const tellView = () => { if (joined) send(JSON.stringify({ view: view() })) }

export const term = await openTerminal($('term'), {
  // The server decides the size, as several pages can show the same shell.
  autofit: false,
  onFit: () => { if (sizeIsOurs) tellView() },
  // The server also answers programs, with or without a page.
  onData: (bytes, from) => { if (from === 'user') send(bytes) },
  onTitle: (title) => { document.title = title || 'Shell' },
  onModifiers: (bits) => $('ctrl').setAttribute('aria-pressed', String(!!(bits & 4))),
})

function connect(start) {
  clearTimeout(timer)
  socket?.close()
  joined = ended = false
  heard = Date.now()
  const asked = new URLSearchParams({ name, view: JSON.stringify(view()), ...(start && { start }) })
  const mine = socket = new WebSocket(`${location.origin.replace('http', 'ws')}/shell?${asked}`)
  mine.binaryType = 'arraybuffer'
  // One message after the other, each when the terminal is done with those before.
  let turn = Promise.resolve(), done = 0
  const tell = () => { mine.send(JSON.stringify({ done })); done = 0 }
  const take = async (data) => {
    if (mine !== socket) return
    if (typeof data === 'string') {
      const { cols, rows, yours } = JSON.parse(data)
      // Without a size it is the server's beat, which wants an answer.
      if (!cols) return tell()
      sizeIsOurs = yours
      return term.resize(cols, rows)
    }
    const bytes = new Uint8Array(data)
    // The first bytes are the screen as it is, the others what the shell prints from then on.
    if (joined) term.write(bytes)
    else {
      term.restore(bytes)
      joined = true
      pause = FIRST_PAUSE
      $('note').textContent = ''
      if (sizeIsOurs) tellView()
    }
    while (term.waiting && mine === socket) await sleep(5)
    done += bytes.length
    if (done > 1 << 16) tell()
  }
  mine.onmessage = ({ data }) => { heard = Date.now(); turn = turn.then(() => take(data)) }
  mine.onclose = ({ code, reason }) => turn.finally(() => {
    if (mine !== socket) return
    joined = false
    ended = code === 4000
    $('again').hidden = !ended
    $('note').textContent = ended ? reason : 'Connecting again …'
    if (!ended) { timer = setTimeout(again, pause); pause = Math.min(pause * 2, LONGEST_PAUSE) }
  })
}
// A browser doesn't say why a connection failed, but a page that has to log in is sent elsewhere.
const again = async () => {
  clearTimeout(timer)
  const home = await fetch('/', { signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (home?.redirected) location.assign('/login.html'); else connect()
}
const silent = () => Date.now() - heard > SILENCE
const look = () => {
  if (document.hidden || ended || (socket.readyState !== WebSocket.CLOSED && !silent())) return
  pause = FIRST_PAUSE
  again()
}
connect(true)
setInterval(() => { if (socket.readyState !== WebSocket.CLOSED && silent()) again() }, 5000)
document.addEventListener('visibilitychange', look)
addEventListener('online', look)
addEventListener('hashchange', () => location.reload())
// The page used last decides the size.
for (const kind of ['focus', 'pointerdown', 'keydown']) addEventListener(kind, () => { if (!sizeIsOurs) tellView() }, true)

$('again').onclick = () => { $('again').hidden = true; connect(true); term.focus() }
for (const b of document.querySelectorAll('nav button')) {
  // The phone's keyboard stays as it is, open or closed.
  for (const kind of ['pointerdown', 'mousedown']) b.addEventListener(kind, (e) => e.preventDefault())
  b.onclick = () => { if (b.dataset.key) term.key(b.dataset.key); else term.holdModifiers(term.modifiers ^ 4) }
}
// Safari lays its keyboard over the page instead of making it smaller.
const { visualViewport: seen } = window
seen.addEventListener('resize', () => { if (seen.scale === 1) { document.querySelector('main').style.height = seen.height < innerHeight - 1 ? `${seen.height}px` : ''; scrollTo(0, 0) } })
if (matchMedia('(hover: hover) and (pointer: fine)').matches) term.focus()
