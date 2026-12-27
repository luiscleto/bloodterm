// What a program tells the terminal and its host: bell, title, clipboard, progress and so on.
import { make } from './dom.js'

const TMUX = ['start', 'output', 'answer', 'news', 'end']
// How long tmux may take to detach, in ms.
const GONE = 3000
const PROGRESS = ['none', 'normal', 'error', 'unknown', 'paused'], MARKS = ['prompt', 'command', 'output', 'end']
const encoder = new TextEncoder(), decoder = new TextDecoder()
const fromBase64 = (s) => decoder.decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))
const toBase64 = (text) => btoa(Array.from(encoder.encode(text), (b) => String.fromCharCode(b)).join(''))

export function program(t) {
  const { o } = t, { frame, pane } = t.el
  const glow = make('div', 'bt-bell', frame, { 'aria-hidden': 'true' })
  const bar = make('div', 'bt-progress', frame, { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' })
  let waiting = ''
  const ask = t.button(frame, o.words.sent, () => { ask.hidden = true; void t.select.copyText(waiting) }, { name: 'bt-panel bt-pill bt-ask' })
  // tmux's control mode, with nobody here who shows its windows. If there is no tmux, only something
  // that looks like it, nothing answers. This is how control mode ends.
  const leaving = t.timer()
  const leave = t.button(frame, o.words.tmux, () => {
    o.onData?.(encoder.encode('detach-client\n'), 'user')
    leaving.set(() => { if (controlled) t.write('\x1b\\') }, GONE)
  }, { name: 'bt-panel bt-pill bt-ask' })
  let controlled = false
  bar.hidden = ask.hidden = leave.hidden = true

  const showProgress = (state, percent) => {
    bar.hidden = !o.progress || state === 'none'
    bar.className = `bt-progress ${percent === null && state !== 'paused' ? 'unknown' : state}`
    bar.style.setProperty('--at', `${percent ?? 100}%`)
    if (percent === null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', percent)
  }
  // The browser only allows this shortly after a key or a click. If it refuses, a button asks.
  const copy = async (text) => {
    if (!text) return
    try { await navigator.clipboard.writeText(text); o.onCopy?.(text) } catch { waiting = text; ask.hidden = false }
  }
  const answer = async (which) => {
    const text = await o.readClipboard(which)
    if (!t.closed && !controlled && typeof text === 'string') o.onData?.(encoder.encode(`\x1b]52;${which || 'c'};${toBase64(text)}\x1b\\`), 'terminal')
  }
  const hear = {
    bell() {
      // Starts the animation again.
      if (o.bell) { glow.classList.remove('rung'); void glow.offsetWidth; glow.classList.add('rung') }
      o.onBell?.()
    },
    title: (b) => o.onTitle?.(decoder.decode(b)),
    folder: (b) => o.onFolder?.(decoder.decode(b)),
    copy(b) { if (o.programCopies) { try { void copy(fromBase64(decoder.decode(b).split('\0')[1] ?? '')) } catch { /* not base64 */ } } },
    ask(b) { if (o.readClipboard) answer(decoder.decode(b)).catch(() => {}) },
    note(b) { const [title, body = ''] = decoder.decode(b).split('\0'); o.onNotify?.({ title, body }) },
    progress(b) {
      const state = PROGRESS[b[0]], percent = b[1] === 255 ? null : b[1]
      showProgress(state, percent)
      o.onProgress?.({ state, percent })
    },
    mark: (b) => o.onMark?.({ kind: MARKS[b[0]], code: b.length > 1 ? new DataView(b.buffer, b.byteOffset).getInt32(1, true) : null }),
    tmux(b) {
      const kind = TMUX[b[0]], text = (from) => decoder.decode(b.subarray(from))
      if (kind === 'start' || kind === 'end') {
        controlled = kind === 'start'
        leaving.clear()
        const { focused } = t.typing, had = document.activeElement === leave
        leave.hidden = !controlled || !!o.onTmux
        leave.disabled = o.readOnly
        if (focused && !leave.hidden) leave.focus(); else if (had) t.typing.focus()
      }
      if (kind === 'output') o.onTmux?.({ kind, pane: new DataView(b.buffer, b.byteOffset).getUint32(1, true), bytes: b.subarray(5) })
      else if (kind === 'answer') o.onTmux?.({ kind, ok: !!(b[1] & 1), asked: !!(b[1] & 2), cut: !!(b[1] & 4), text: text(2) })
      else o.onTmux?.({ kind, text: text(1) })
    },
    pointer(b) { const name = decoder.decode(b); pane.style.cursor = name !== 'none' && CSS.supports('cursor', name) ? name : '' },
  }
  return {
    hear: ({ name, bytes }) => hear[name]?.(bytes),
    // Whether terminal replies must be held back: while control mode is active, tmux would read them as commands.
    holdsReplies: (events) => controlled && !events.some(({ name, bytes }) => name === 'tmux' && TMUX[bytes[0]] === 'end'),
  }
}
