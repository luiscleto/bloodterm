// The module's functions, and the only place here that calls them. They mirror
// exports/exports.blood; whoever changes one side raises INTERFACE on both.
//
// Lists and texts are decoded or copied, except where a comment says that a result is valid only
// until the next call: that one is a view into the module's memory, which the next call overwrites.
const INTERFACE = 8

// What `state()` returns, in the order of Term.state in term/term.blood.
const STATE = [
  'cols', 'rows', 'kept', 'dropped', 'alt',
  'cursorPlace', 'cursorCol', 'cursorShape', 'cursorShown', 'cursorBlinks', 'cursorWidth',
  'wantsMouse', 'holdsOutput', 'scrollsItself', 'wantsEveryKey', 'wantsReleases',
  'hasPick', 'pickIsBlock', 'fromPlace', 'fromCol', 'toPlace', 'toCol',
  'saidBytes', 'eventBytes',
  'inkColor', 'baseColor', 'cursorColor', 'looks',
  'glyphs', 'pictures',
  'droppedHigh', 'blinks',
]
const EVENTS = ['', 'bell', 'title', 'folder', 'copy', 'ask', 'note', 'progress', 'mark', 'pointer', 'tmux']
const PICK = { none: 0, from: 1, word: 2, line: 3, to: 4, first: 5, last: 6, all: 7, block: 8, output: 9 }
const PICTURE = ['id', 'gen', 'place', 'col', 'dx', 'dy', 'sx', 'sy', 'sw', 'sh', 'cols', 'rows', 'ownCols', 'ownRows', 'z', 'piece', 'across']
export const KEY = { press: 0, repeat: 1, release: 2 }
export const MOUSE = { press: 0, release: 1, move: 2 }
export const NO_BUTTON = 3
// Only this many matches are counted, those nearest to where the search began.
export const MOST_FOUND = 100000
// Scripts whose words are drawn whole, as `is_joining` in cells.blood has them, and which of them run
// from right to left.
export const JOINING = /[\u0590-\u0dff\u0f00-\u109f\u1780-\u18af\u{11000}-\u{11fff}]/u, RIGHT_TO_LEFT = /[\u0590-\u08ff]/
// A cell for the graphics card is five numbers: character, ink, ground, lines, colour of the line.
export const CELL = 5
// A ground with this bit is the terminal's own background, not a colour a program chose.
export const OWN_GROUND = 1 << 24
// Lines of a cell or a run: the kind of underline (0 to 5) in the lowest three bits, then these.
export const UNDERLINE = 7, STRUCK = 8, OVERLINED = 16, BOLD = 32, ITALIC = 64, BLINK = 128
// Of a run: signs drawn as a whole, which the font may join.
export const SIGNS = 256

// The module takes output in parts of at most this many bytes.
const PART = 16384

const encoder = new TextEncoder(), decoder = new TextDecoder()

// address -> the compiled module, shared by all terminals of a page and with preload.js and inline.js,
// which are built into files of their own. inline.js adds 'inline NAME' -> what compiles the module it holds.
export const modules = globalThis[Symbol.for('bloodterm')] ??= new Map()
export const load = (url, name = 'bloodterm') => {
  // inline.js brings them with it, and then nothing is fetched.
  const inside = modules.get(`inline ${name}`), key = inside ? name : String(url)
  if (!modules.has(key)) modules.set(key, (inside ? inside() : WebAssembly.compileStreaming(fetch(url))).catch((e) => { modules.delete(key); throw e }))
  return modules.get(key)
}

// The module lies beside these scripts. Vite before 8 copies only the scripts while a page is being
// developed, so there it is taken from where they came from.
export const served = (url) => url.href.replace('/.vite/deps/', '/bloodterm/web/')
export const beside = () => served(new URL('./bloodterm.wasm', import.meta.url))

// Memory shared with a module: `room` for some bytes, views of these, and buffers that grow and stay.
export function memoryOf(e) {
  const room = (n) => { const at = e.blood_alloc(n, 16) >>> 0; if (!at) throw new Error('out of memory'); return at }
  const bytes = (at, n) => new Uint8Array(e.memory.buffer, at, n), numbers = (at, n) => new Uint32Array(e.memory.buffer, at, n)
  const buffer = () => {
    const b = { at: 0, size: 0, atLeast(n) {
      if (n <= b.size) return b.at
      // The new one first: if there is no memory for it, the old one is still good.
      const size = Math.max(n, b.size * 2, 4096), at = room(size)
      if (b.at) e.blood_free(b.at, b.size)
      b.size = size
      return b.at = at
    } }
    return b
  }
  return { room, bytes, numbers, buffer }
}

export async function openCore({ cols, rows, history, wasm }) {
  const e = (await WebAssembly.instantiate(await load(wasm ?? beside()), {})).exports
  if (e.bt_interface?.() !== INTERFACE) throw new Error('bloodterm.wasm is from another version than these scripts')
  e.__wasm_call_ctors?.()
  const h = e.bt_open(cols, rows, history)

  // One buffer that stays for what goes in, one for what comes out.
  const { room, bytes, numbers, buffer } = memoryOf(e)
  const inward = buffer(), outward = buffer()
  const give = (b, use) => { const at = inward.atLeast(b.length); bytes(at, b.length).set(b); return use(at, b.length) }
  const giveText = (text, use) => give(encoder.encode(text), use)
  // What a call writes, valid until the next call. It is asked again if it needed more room.
  const take = (call) => {
    let n = call(outward.atLeast(4096), outward.size) >>> 0
    if (n > outward.size) n = call(outward.atLeast(n), outward.size) >>> 0
    return bytes(outward.at, n)
  }
  const takeText = (call) => decoder.decode(take(call))
  const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength)
  const list = (count, call) => { const at = outward.atLeast(count * 4); return numbers(at, call(at, count) >>> 0) }

  // Of a place, only the lowest 32 bits go in and out. The rest follows from the rows that are kept,
  // which it is always near.
  let dropped = 0
  const full = (low) => Math.max(0, dropped + ((low - dropped) | 0))

  const pick = (how, place = 0, col = 0) => e.bt_pick(h, how, place, col) >>> 0
  const exported = (how) => (lines = 0xffffffff) => takeText((at, n) => e.bt_export(h, how, lines, at, n))
  // To people a piece of a picture is a space, not a sign that no font has.
  const readable = (how) => (lines) => exported(how)(lines).replace(/\u{10eeee}\p{M}*/gu, ' ')
  const state = {}
  const readState = () => {
    const at = outward.atLeast(STATE.length * 4)
    if (e.bt_state(h, at, STATE.length) !== STATE.length) throw new Error('this terminal has ended')
    const v = numbers(at, STATE.length)
    for (let i = 0; i < STATE.length; i++) state[STATE[i]] = v[i]
    dropped = state.dropped += state.droppedHigh * 2 ** 32
    for (const k of ['cursorPlace', 'fromPlace', 'toPlace']) state[k] = full(state[k])
    return state
  }
  let grid = 0, gridBytes = 0, changed = 0, changedRows = 0

  return {
    // ---- In
    // Takes a part of the output, from `from` on, and returns how many bytes that was.
    write: (b, from = 0) => give(b.subarray(from, from + PART), (at, n) => e.bt_write(h, at, n)) >>> 0,
    // Returns where the row at `place` is now.
    resize: (cols, rows, place) => { const low = e.bt_resize(h, cols, rows, place); readState(); return full(low) },
    clear: () => e.bt_clear(h),
    // Text, background, cursor, and the sixteen colours of programs.
    theme(colors) { const at = inward.atLeast(colors.length * 4); numbers(at, colors.length).set(colors); e.bt_theme(h, at, colors.length) },
    // The cursor until a program chooses one, by its DECSCUSR number.
    cursor: (shape) => e.bt_cursor(h, shape),
    contrast: (ratio) => e.bt_contrast(h, Math.round(ratio * 10)),
    cellSize: (w, tall) => e.bt_cell(h, w, tall),
    // Which characters beside ASCII are exactly one cell wide in the page's font: 1 letters of
    // Latin and the like, 2 lines, 4 blocks.
    evenGroups: (groups) => e.bt_even(h, groups),
    // Whether words in Arabic and the like are drawn whole, and signs that the font may join.
    joins: (words, signs) => e.bt_joins(h, (words ? 1 : 0) | (signs ? 2 : 0)),
    allowPictures: (on) => e.bt_allow_pictures(h, on ? 1 : 0),
    allowCopies: (on) => e.bt_allow_copies(h, on ? 1 : 0),
    showsTmux: (on) => e.bt_shows_tmux(h, on ? 1 : 0),

    // One object, filled again by each call.
    state: readState,

    // ---- Rows
    // Two numbers for each row: whose it is, and how often it changed. Valid until the next call.
    rowKeys(place, count) { const at = outward.atLeast(count * 8); e.bt_keys(h, place, at, count * 2); return numbers(at, count * 2) },
    // A row as runs of characters that look the same.
    runs(place) {
      const b = take((at, n) => e.bt_runs(h, place, at, n)), v = view(b), all = []
      for (let at = 0; at < b.length;) {
        const n = (i) => v.getUint32(at + i * 4, true), size = n(6)
        all.push({ ink: n(0), ground: n(1), lines: n(2), line: n(3), col: n(4), cols: n(5), text: decoder.decode(b.subarray(at + 28, at + 28 + size)) })
        at += 28 + ((size + 3) & ~3)
      }
      return all
    },
    line: (place) => takeText((at, n) => e.bt_line(h, place, at, n)),
    // A row for the host, or null. `columns` has the column of each unit of the text, and at the end the one after it.
    row(place) {
      const b = take((at, n) => e.bt_row(h, place, at, n)).slice(), v = view(b), n = (i) => v.getUint32(i * 4, true)
      if (!b.length) return null
      const text = decoder.decode(b.subarray(12 + n(2) * 4)), columns = []
      let i = 3
      for (const c of text) { for (let k = 0; k < c.length; k++) columns.push(n(i)); i++ }
      return { text, columns: [...columns, n(1)], wrapped: !!n(0) }
    },
    // Cells for the graphics card, in a grid of `slots` rows, and which of these changed. Valid until the next call.
    paint(place, count, slots, cols) {
      const size = slots * cols * CELL * 4
      if (size !== gridBytes || slots !== changedRows) {
        if (grid) { e.blood_free(grid, gridBytes); e.blood_free(changed, changedRows * 4) }
        grid = room(gridBytes = size); changed = room((changedRows = slots) * 4)
      }
      const n = e.bt_paint(h, place, count, grid, slots * cols * CELL, changed, slots) >>> 0
      return { changed: numbers(changed, n), grid: numbers(grid, slots * cols * CELL) }
    },
    // Characters that have to be drawn into the texture, each into `wide` places from `slot` on.
    newGlyphs() {
      const b = take((at, n) => e.bt_glyphs(h, at, n)), v = view(b), all = []
      for (let at = 0; at < b.length;) {
        const n = (i) => v.getUint32(at + i * 4, true), size = n(3)
        all.push({ slot: n(0), face: n(1), wide: n(2), text: decoder.decode(b.subarray(at + 16, at + 16 + size)) })
        at += 16 + ((size + 3) & ~3)
      }
      return all
    },
    forgetGlyphs: () => e.bt_forget(h),

    // ---- Out
    // Bytes for the program.
    said: () => take((at, n) => e.bt_said(h, at, n)).slice(),
    events() {
      const b = take((at, n) => e.bt_events(h, at, n)).slice(), v = view(b), all = []
      for (let at = 0; at < b.length;) {
        const size = v.getUint32(at + 1, true)
        all.push({ name: EVENTS[b[at]], bytes: b.subarray(at + 5, at + 5 + size) })
        at += 5 + size
      }
      return all
    },
    // New rows for a screen reader. `more` says "$n more rows".
    news: (more) => giveText(more, (from, len) => takeText((at, n) => e.bt_news(h, from, len, at, n))),

    // ---- Keys, mouse and wheel, for the program. They return whether it wants them.
    key: (name, held, action = KEY.press) => giveText(name, (at, n) => e.bt_key(h, at, n, held, action)) === 1,
    typed: (text) => giveText(text, (at, n) => e.bt_typed(h, at, n, 0)),
    paste: (text) => giveText(text, (at, n) => e.bt_typed(h, at, n, 1)),
    focused: (on) => e.bt_focused(h, on ? 1 : 0),
    mouse: (button, action, held, { row, col }) => e.bt_mouse(h, button, action, held, row, col) === 1,
    wheel: (turns, held, { row, col }) => e.bt_wheel(h, turns, held, row, col),
    // A finger that scrolls inside a program. `now` is in ms; `turn` is how far one turn of the wheel is.
    finger: {
      down: (y, now) => { e.bt_finger(h, 0, y, now, 1) },
      // How many turns that was.
      moved: (y, now, turn) => e.bt_finger(h, 1, y, now, turn),
      // Whether it glides on.
      up: (now) => e.bt_finger(h, 2, 0, now, 1) === 1,
      glide: (now, turn) => e.bt_finger(h, 3, 0, now, turn),
      stop: () => { e.bt_finger(h, 4, 0, 0, 1) },
    },
    gliding: () => e.bt_gliding(h) === 1,

    // ---- The selection
    pick: {
      none: () => { pick(PICK.none) }, all: () => { pick(PICK.all) },
      from: (p) => { pick(PICK.from, p.place, p.col) }, to: (p) => { pick(PICK.to, p.place, p.col) },
      word: (p) => { pick(PICK.word, p.place, p.col) }, line: (p) => { pick(PICK.line, p.place, p.col) },
      block: () => { pick(PICK.block) },
      // Moves the 'first' or 'last' end. Returns which one that is now: past the other they swap.
      end: (which, p) => (pick(PICK[which], p.place, p.col) === PICK.first ? 'first' : 'last'),
      output: (place) => pick(PICK.output, place) === 1,
    },
    picked: () => takeText((at, n) => e.bt_picked(h, at, n)),

    // ---- Finding
    // Begins a search from a row on, the nearest rows first. If it is quiet, the matches of the last one
    // stay until this one has ended.
    seek: (place, quiet) => e.bt_seek(h, place, quiet ? 1 : 0),
    // The next piece of text to look through, each line ending with a newline; nothing at the end. Valid
    // until the next call. `takeFound` takes what was found in it, as match.js lists it.
    piece: () => take((at, n) => e.bt_piece(h, at, n)),
    takeFound(hits, byByte) {
      const at = inward.atLeast(hits.length * 4)
      numbers(at, hits.length).set(hits)
      e.bt_take_found(h, at, hits.length, byByte ? 1 : 0)
    },
    forgetFound: () => e.bt_forget_found(h),
    // How many there are, and how many of them above the row where the search began.
    tally: () => ({ count: e.bt_count(h, 0) >>> 0, above: e.bt_count(h, 1) >>> 0 }),
    // Up to `most` matches from `place` on.
    found(place, most) {
      const v = list(most * 4, (at, n) => e.bt_found(h, place, at, n) * 4), all = []
      for (let i = 0; i < v.length; i += 4) all.push({ index: v[i], place: full(v[i + 1]), col: v[i + 2], cells: v[i + 3] })
      return all
    },
    match(i) { const v = list(3, (at, n) => e.bt_match(h, i, at, n) * 3); return v.length ? { place: full(v[0]), col: v[1], cells: v[2] } : null },

    // ---- Prompts and links
    // The nearest prompt above or below a row, or null.
    prompt: (place, below) => { const n = e.bt_prompt(h, place, below ? 1 : 0); return n < 0 ? null : full(n) },
    // The commands whose prompts are in these rows. `failed` is null while that isn't known.
    prompts(place, count) {
      const v = list(count * 2, (at, n) => e.bt_prompts(h, place, count, at, n) * 2), all = []
      for (let i = 0; i < v.length; i += 2) all.push({ place: full(v[i]), failed: [null, false, true][v[i + 1]] })
      return all
    },
    link(place, col) {
      const b = take((at, n) => e.bt_link(h, place, col, at, n))
      if (!b.length) return null
      const v = view(b), n = (i) => v.getUint32(i * 4, true)
      return { from: { place: full(n(0)), col: n(1) }, to: { place: full(n(2)), col: n(3) }, left: n(4), right: n(5), uri: decoder.decode(b.subarray(28, 28 + n(6))), other: decoder.decode(b.subarray(28 + n(6))) }
    },
    // The whole line around a row, over all the rows it wraps to: its text, and the cell of each character.
    lineAround(place) {
      const b = take((at, n) => e.bt_around(h, place, at, n)).slice(), v = view(b), n = b.length < 4 ? 0 : v.getUint32(0, true)
      return { text: decoder.decode(b.subarray(4 + n * 8)), cell: (i) => (i < n ? { place: full(v.getUint32(4 + i * 8, true)), col: v.getUint32(8 + i * 8, true) } : null) }
    },

    // ---- Pictures
    pictures(place, count) {
      const b = take((at, n) => e.bt_pictures(h, place, count, at, n)), v = numbers(b.byteOffset, b.length >> 2), all = []
      for (let i = 0; i + PICTURE.length <= v.length; i += PICTURE.length) {
        const p = Object.fromEntries(PICTURE.map((name, k) => [name, v[i + k]]))
        // Below 0 if it starts above the first row, or lies under the text.
        p.place = dropped + ((p.place - dropped) | 0); p.z |= 0
        all.push(p)
      }
      return all
    },
    // Picture `n` of an image: 0 is the image itself, those from 1 on are the others of one that moves.
    image(id, n) {
      const b = take((at, size) => e.bt_image(h, id, n, at, size)), head = n ? 9 : 6
      if (b.length < head * 4) return null
      const v = view(b), k = Array.from({ length: head }, (_, i) => v.getUint32(i * 4, true)), data = b.slice(head * 4)
      const root = { format: ['', 'rgb', 'rgba', 'png', 'jpeg', 'gif', 'webp'][k[0]], w: k[1], h: k[2], data }
      return n ? { ...root, x: k[3], y: k[4], ms: k[5], base: k[6], color: k[7], replaces: !!k[8] } : { ...root, count: k[3], ms: k[4], moves: k[5] === 2 }
    },

    // ---- Everything as text, as output that draws it again, or as a page
    text: readable(0), output: exported(1), html: readable(2), pickedHtml: () => readable(3)(0),
    // All of it as output that draws it again, for `restore`.
    save: (lines = 0xffffffff) => take((at, n) => e.bt_save(h, lines, at, n)).slice(),
    // False if `b` isn't what `save` gave.
    restore: (b) => !!give(b, (at, n) => e.bt_restore(h, at, n)),
    memory: () => e.memory.buffer.byteLength,
    // After a crash inside it no call works any more, and there is nothing left to close.
    close: () => { try { e.bt_close(h) } catch { /* It is gone with its memory. */ } },
  }
}
