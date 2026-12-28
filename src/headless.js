// A terminal without a page, for a server that keeps a session while nobody watches. It uses the
// same core as the page. headless.d.ts describes it.
import { readFile } from 'node:fs/promises'
import { modules, openCore } from './core.js'
import { themeOf } from './theme.js'

const NOT_SAVED = 'restore takes what save() gave, all of it and nothing else'
const encoder = new TextEncoder()

export async function openHeadless({ cols = 80, rows = 24, history = 10000, tmux = false, cell, theme, onData, wasm = new URL('./bloodterm.wasm', import.meta.url) } = {}) {
  const key = String(wasm)
  // `fetch` doesn't read files everywhere. With inline.js there may be none.
  if (!modules.has('inline bloodterm') && !modules.has(key)) modules.set(key, readFile(wasm).then((b) => WebAssembly.compile(b)).catch((e) => { modules.delete(key); throw e }))
  const core = await openCore({ cols, rows, history, wasm })
  core.showsTmux(tmux)
  let closed = false
  // Taken out also when nobody wants them, so that they don't pile up.
  const flush = () => {
    const { saidBytes, eventBytes } = core.state()
    if (eventBytes) core.events()
    if (saidBytes) { const said = core.said(); onData?.(said) }
  }
  // For another page these can change; what a page has them for, programs ask about here.
  const setOptions = (more) => {
    for (const k of Object.keys(more)) if (k !== 'cell' && k !== 'theme') throw new TypeError(`only cell and theme can change, not ${k}`)
    if (closed) return
    if ('theme' in more) { const { ink, base, cursor, ansi } = themeOf(more.theme); core.theme([ink, base, cursor, ...ansi]) }
    if ('cell' in more) { const { width = 0, height = 0 } = more.cell ?? {}; core.cellSize(Math.round(width), Math.round(height)) }
    flush()
  }
  setOptions({ cell, theme })
  return {
    setOptions,
    write(b) {
      if (closed) return
      const bytes = typeof b === 'string' ? encoder.encode(b) : b
      for (let at = 0; at < bytes.length;) { at += core.write(bytes, at); flush() }
    },
    resize(cols, rows) { if (!closed) { core.resize(cols, rows, 0); flush() } },
    get size() { const { cols, rows } = core.state(); return { cols, rows } },
    text: core.text,
    save: core.save,
    restore(saved) { if (!closed) { if (!core.restore(saved)) throw new TypeError(NOT_SAVED); flush() } },
    close() { if (!closed) { closed = true; core.close() } },
  }
}
