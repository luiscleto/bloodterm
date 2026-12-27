// A shell that lives on without a page. A terminal kept here knows its screen, for whoever joins later.
import { homedir } from 'node:os'
import { openHeadless } from 'bloodterm/headless.js'
import { spawn } from 'node-pty'

// So many bytes may be on their way to a page, or wait there, before the shell has to wait.
const MOST_OWED = 1 << 20
// Without a page for this long, the shell ends.
const IDLE = 24 * 3600 * 1000
// The shells get this process's environment.
process.env.COLORTERM = 'truecolor'
const number = (s) => Math.max(2, Math.min(1000, Math.trunc(s) || 2))

export async function openShell(size, ended) {
  const pages = new Set()
  let last, over = false, idle, answered = 0
  const [cols, rows] = size.map(number)
  // Programs ask the terminal things. The answers come from here and never from a page, so that there
  // is always exactly one. A program that asks without end and never reads gets no more of them.
  const kept = await openHeadless({ cols, rows, onData: (b) => { if ((answered += b.length) < MOST_OWED) pty.write(b) } })
  const pty = spawn(process.env.SHELL || 'bash', [], { name: 'xterm-256color', cols, rows, cwd: homedir(), encoding: null })

  const rest = () => { if (!pages.size && !over) idle = setTimeout(() => pty.kill(), IDLE) }
  const send = (page, bytes) => { page.owed += bytes.length; page.send(bytes) }
  // The slowest page sets the pace.
  const pace = () => { if ([...pages].some((p) => p.owed > MOST_OWED)) pty.pause(); else pty.resume() }
  // The page used last decides the size, and the others show the same.
  const resize = (page, size) => {
    const [cols, rows] = size.map(number)
    last = page
    // It fails if the shell has let go of its terminal, just before it ends.
    try { pty.resize(cols, rows) } catch { return }
    kept.resize(cols, rows)
    for (const p of pages) p.send(`size ${cols} ${rows} ${p === last ? 'yours' : ''}`)
  }

  pty.onData((bytes) => {
    kept.write(bytes)
    for (const p of pages) send(p, bytes)
    pace()
  })
  pty.onExit(() => {
    over = true
    clearTimeout(idle)
    ended()
    for (const p of pages) p.close(4000, 'The shell has ended.')
    kept.close()
  })
  rest()

  return {
    // The page gets the size, then the screen, then all that follows. Nothing comes in between, as
    // this runs in one go.
    join(page, size) {
      if (page.readyState !== page.OPEN) return
      clearTimeout(idle)
      page.owed = 0
      pages.add(page)
      resize(page, size)
      send(page, kept.save())
      pace()
      page.on('message', (data, typed) => {
        if (over) return
        if (typed) { answered = 0; pty.write(data); return }
        const [what, ...numbers] = String(data).split(' ')
        if (what === 'size') resize(page, numbers)
        if (what === 'done') { page.owed -= Number(numbers[0]) || 0; pace() }
      })
      page.on('close', () => { pages.delete(page); pace(); rest() })
    },
  }
}
