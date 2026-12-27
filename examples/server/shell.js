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
const number = (n) => Math.max(2, Math.min(1000, Math.trunc(n) || 2))
const read = (text) => { try { return JSON.parse(text) ?? {} } catch { return {} } }

// `view` is what a page says of itself: { cols, rows, cell, theme }, as JSON.
export async function openShell(view, ended) {
  const pages = new Set()
  let last, over = false, idle, watch, answered = 0
  const { cell, theme, ...size } = read(view), cols = number(size.cols), rows = number(size.rows)
  // Programs ask the terminal things. The answers come from here and never from a page, so that there
  // is always exactly one. A program that asks without end and never reads gets no more of them.
  const kept = await openHeadless({ cols, rows, cell, theme, onData: (b) => { if ((answered += b.length) < MOST_OWED) pty.write(b) } })
  const pty = spawn(process.env.SHELL || 'bash', [], { name: 'xterm-256color', cols, rows, cwd: homedir(), encoding: null })

  const rest = () => { if (!pages.size && !over) idle = setTimeout(() => pty.kill(), IDLE) }
  const send = (page, bytes) => { page.owed += bytes.length; page.send(bytes) }
  const runs = () => { try { return process.kill(pty.pid, 0) } catch { return false } }
  // The slowest page sets the pace. But node-pty throws away what is unread 200 ms after a shell has
  // ended, so while the shell waits, this looks whether it still runs, and if not, reads the rest.
  const pace = () => {
    clearTimeout(watch)
    if ([...pages].some((p) => p.owed > MOST_OWED) && runs()) { pty.pause(); watch = setTimeout(pace, 50) } else pty.resume()
  }
  // The page used last decides the size, and the others show the same. Programs that ask are told
  // its colours and the size of its cells.
  const show = (page, { cell, theme, ...size }) => {
    const cols = number(size.cols), rows = number(size.rows)
    last = page
    // It fails if a page sends nonsense.
    try { kept.setOptions({ cell, theme }) } catch (e) { console.error(e) }
    // It fails if the shell has let go of its terminal, just before it ends.
    try { pty.resize(cols, rows) } catch { return }
    kept.resize(cols, rows)
    for (const p of pages) p.send(JSON.stringify({ cols, rows, yours: p === last }))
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
    join(page, view) {
      if (page.readyState !== page.OPEN) return
      clearTimeout(idle)
      page.owed = 0
      pages.add(page)
      show(page, read(view))
      send(page, kept.save())
      pace()
      // Binary messages carry user input; text messages carry JSON control messages.
      page.on('message', (data, isBinary) => {
        if (over) return
        if (isBinary) { answered = 0; pty.write(data); return }
        const { view, done } = read(data)
        if (view) show(page, view)
        if (done) { page.owed -= Number(done) || 0; pace() }
      })
      page.on('close', () => { pages.delete(page); pace(); rest() })
    },
  }
}
