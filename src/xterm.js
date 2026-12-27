// xterm.js's interface, for pages that were written for it. xterm.d.ts describes what is covered.
//
//   import { Terminal, FitAddon } from 'bloodterm/xterm.js'   // in place of '@xterm/xterm' and '@xterm/addon-fit'
//
// `new Terminal()` and `open()` return at once, `openTerminal` doesn't. So the terminal opens in an
// element of its own, also before it is in the page, and what the host does meanwhile waits in order.
// What isn't covered throws and says its name. An option that isn't only warns, and the page goes on;
// those that tune how xterm.js draws are ignored.
import { measured } from './layout.js'
import { withDefaults } from './options.js'
import { openTerminal } from './terminal.js'
import { BLOOD, number } from './theme.js'

const missing = (what) => new Error(`bloodterm/xterm.js doesn't cover ${what}`)
const warned = new Set()
const warn = (what) => { if (!warned.has(what)) { warned.add(what); console.warn(missing(what).message) } }
const own = withDefaults({}), WEIGHTS = { normal: 400, bold: 700 }, weight = (w) => WEIGHTS[w] ?? Number(w)
const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
const COLORS = [...ANSI, ...ANSI.map((c) => `bright${c[0].toUpperCase()}${c.slice(1)}`)]

// Options and what they are here, if they are something else. `options` shows these values until the host sets others.
const SHOWN = {
  cursorBlink: own.cursorBlink, cursorStyle: 'block', disableStdin: false, fontFamily: own.fontFamily, fontSize: own.fontSize, fontWeight: 'normal', fontWeightBold: 'bold',
  letterSpacing: own.letterSpacing, lineHeight: own.lineHeight, minimumContrastRatio: own.minimumContrast, scrollback: own.history, theme: {}, convertEol: false, linkHandler: null,
}
const NATIVE = {
  cursorBlink: (cursorBlink) => ({ cursorBlink }), cursorStyle: (cursorStyle) => ({ cursorStyle }),
  fontFamily: (fontFamily) => ({ fontFamily }), fontSize: (fontSize) => ({ fontSize }), fontWeight: (w) => ({ fontWeight: weight(w) }), fontWeightBold: (w) => ({ fontWeightBold: weight(w) }),
  letterSpacing: (letterSpacing) => ({ letterSpacing }), lineHeight: (lineHeight) => ({ lineHeight }), minimumContrastRatio: (minimumContrast) => ({ minimumContrast }),
  scrollback: (history) => ({ history }), theme: (theme) => ({ theme: themeFrom(theme) }),
}
// These only tune how xterm.js draws, scrolls or logs, or ask for what is always so here.
const IGNORED = {
  allowProposedApi: false, allowTransparency: false, altClickMovesCursor: true, cursorInactiveStyle: 'outline', cursorWidth: 1, customGlyphs: true, documentOverride: null,
  drawBoldTextInBrightColors: true, fastScrollModifier: 'alt', fastScrollSensitivity: 5, logLevel: 'info', logger: null, overviewRuler: {}, rescaleOverlappingGlyphs: false,
  screenReaderMode: true, scrollSensitivity: 1, smoothScrollDuration: 0,
}
// Of these only the value that does nothing is possible, and stays.
const FIXED = {
  ignoreBracketedPasteMode: false, macOptionClickForcesSelection: false, macOptionIsMeta: false, reflowCursorLine: false, rightClickSelectsWord: false, scrollOnEraseInDisplay: false,
  scrollOnUserInput: true, tabStopWidth: 8, windowOptions: {}, windowsMode: false, windowsPty: {}, wordSeparator: ' ()[]{}\',"`',
}
const OPTIONS = { ...IGNORED, ...FIXED, ...SHOWN }
const doesNothing = (v) => !v || (typeof v === 'object' && Object.values(v).every((x) => !x))

// Parse any CSS colour into { value, strength } (24-bit RGB and alpha), or null if empty or invalid.
let brush
const color = (c) => {
  if (!c) return null
  brush ??= new OffscreenCanvas(1, 1).getContext('2d')
  const [a, b] = ['#000', '#fff'].map((start) => { brush.fillStyle = start; brush.fillStyle = c; return brush.fillStyle })
  if (a !== b) return null
  const parts = a.match(/[\d.]+/g)
  return a[0] === '#' ? { value: number(a), strength: 1 } : { value: parts.slice(0, 3).reduce((n, p) => n * 256 + Number(p), 0), strength: Number(parts[3]) }
}
function themeFrom(theme) {
  if (theme?.extendedAnsi?.length) warn('theme.extendedAnsi')
  const t = {}, set = (to, from) => { const c = color(theme?.[from]); if (c) t[to] = c.value; return c }
  for (const [to, from] of [['ink', 'foreground'], ['base', 'background'], ['cursor', 'cursor'], ['cursorText', 'cursorAccent']]) set(to, from)
  const pick = set('pick', 'selectionBackground')
  if (pick) t.pickStrength = pick.strength
  const ansi = COLORS.map((name) => color(theme?.[name])?.value)
  if (ansi.some((c) => c !== undefined)) t.ansi = ansi.map((c, i) => c ?? BLOOD.ansi[i])
  if (!Object.keys(t).length) return undefined
  const { base = BLOOD.base } = t
  t.isDark = (base >> 16) * 0.3 + (base >> 8 & 255) * 0.59 + (base & 255) * 0.11 < 128
  return t
}

const emitter = () => {
  const all = new Set()
  return {
    on: (call) => { const one = { call }; all.add(one); return { dispose: () => { all.delete(one) } } },
    fire: (value) => { for (const { call } of [...all]) call(value) },
    get heard() { return all.size > 0 },
  }
}
const whole = (n, least) => {
  if (!Number.isInteger(n)) throw new Error('columns and rows are whole numbers')
  return Math.max(least, Math.min(1000, n))
}
const NEWLINE = 10, RETURN = 13
const withReturns = (data) => {
  if (typeof data === 'string') return data.replaceAll('\n', '\r\n')
  const out = new Uint8Array(data.length + data.reduce((n, b) => n + (b === NEWLINE), 0))
  let i = 0
  for (const b of data) { if (b === NEWLINE) out[i++] = RETURN; out[i++] = b }
  return out
}
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
// Keys that send nothing by themselves.
const SILENT = /^(Shift|Control|Alt|AltGraph|Meta|CapsLock|Fn|Dead|Process|Unidentified)$/
// The room inside an element, without its padding.
const room = (el) => {
  const s = getComputedStyle(el), px = (...names) => names.reduce((n, name) => n + parseFloat(s[name]), 0)
  return { width: el.clientWidth - px('paddingLeft', 'paddingRight'), height: el.clientHeight - px('paddingTop', 'paddingBottom'), above: px('paddingTop', 'paddingBottom') }
}
// What the add-ons below use of a terminal.
const INSIDE = Symbol('bloodterm')
const inside = (terminal) => { if (!terminal?.[INSIDE]) throw new Error('This add-on needs the Terminal of bloodterm/xterm.js'); return terminal[INSIDE] }

export class Terminal {
  #term = null; #element; #shown = { ...OPTIONS }; #size; #given = {}; #late = {}; #waiting = []; #addons = new Map(); #web = null
  #started = false; #opened = false; #closed = false; #fitted = false; #cellWas = ''
  // The key that is down and hasn't sent anything yet, and the release that the terminal has asked about already.
  #key = null; #released = null; #keep = null; #moved = null; #focusFrom = null; #telling = false
  #events = Object.fromEntries(['data', 'binary', 'key', 'resize', 'title', 'selection', 'scroll', 'bell', 'parsed', 'found'].map((k) => [k, emitter()]))

  constructor(options = {}) {
    const { cols = 80, rows = 24, wasm, ...rest } = options, e = this.#events
    this.#size = { cols: whole(cols, 2), rows: whole(rows, 1) }
    for (const [name, event] of Object.entries({ onData: e.data, onBinary: e.binary, onResize: e.resize, onTitleChange: e.title, onSelectionChange: e.selection, onScroll: e.scroll, onBell: e.bell, onWriteParsed: e.parsed })) this[name] = event.on
    this.onKey = (call) => {
      const one = e.key.on(call)
      this.#setInput()
      return { dispose: () => { one.dispose(); this.#setInput() } }
    }
    this.options = rest
    this.buffer = this.#buffers()
    this.unicode = widths()
    this.#element = this.#makeElement()
    this[INSIDE] = {
      found: e.found, term: () => this.#term, do: (work) => this.#do(work),
      fit: () => this.#fit(), proposed: () => this.#proposed(), links: (web) => { this.#web = web; this.#setLinks() },
    }
    // Not at once: the host may set options first, or close it again.
    this.ready = Promise.resolve().then(() => this.#start(wasm))
  }

  // ---- Opening
  async #start(wasm) {
    const never = new Promise(() => {})
    if (this.#closed) return never
    this.#started = true
    const e = this.#events
    const term = await openTerminal(this.#element, {
      ...this.#given, ...this.#size, wasm, autofit: false, paddingX: 0, paddingY: 0, programCopies: false,
      onData: (bytes, from) => this.#say(bytes, from), onKey: (event) => this.#hearKey(event),
      onSize: (size) => this.#resized(size), onTitle: e.title.fire, onBell: () => e.bell.fire(), onFind: e.found.fire,
      onSelection: () => e.selection.fire(), onScroll: e.scroll.fire,
      onFontSize: (px) => { this.#shown.fontSize = this.#given.fontSize = px },
      // The cells may be larger or smaller: a font has arrived, or fingers changed the text's size.
      onFit: () => this.#cellChanged(),
    })
    if (this.#closed) { term.close(); return never }
    this.#term = term
    if (Object.keys(this.#late).length) term.setOptions(this.#late)
    const { cols, rows } = this.#size
    term.resize(cols, rows)
    this.#cellChanged()
    for (const work of this.#waiting.splice(0)) work(term)
    // Not if the user went elsewhere meanwhile.
    if (this.#focusFrom && this.#focusFrom === document.activeElement) term.focus()
    return term
  }
  // Now, or once it is there.
  #do(work) { if (this.#closed) return; if (this.#term) work(this.#term); else this.#waiting.push(work) }
  // It is as high as its rows, as with xterm.js: a parent without a height gets one from it.
  #makeElement() {
    const el = document.createElement('div')
    el.className = 'xterm'
    Object.assign(el.style, { position: 'relative', boxSizing: 'border-box' })
    // What comes from none of these is what the key sent.
    for (const name of ['paste', 'mousedown', 'touchstart', 'wheel']) el.addEventListener(name, () => { this.#key = null }, { capture: true, passive: true })
    el.addEventListener('mousemove', (e) => { this.#moved = e }, { capture: true, passive: true })
    el.addEventListener('keyup', (e) => { if (e !== this.#released) this.#keep?.(e); this.#key = null })
    return el
  }
  get element() { return this.#opened ? this.#element : undefined }
  get textarea() {
    if (this.#opened && !this.#term) console.warn('bloodterm/xterm.js: terminal.textarea is there after `await terminal.ready`')
    return this.#term?.element.querySelector('textarea') ?? undefined
  }
  open(parent) {
    if (!parent) throw new Error('open() needs an element')
    if (this.#closed) return
    parent.append(this.#element)
    this.#opened = true
    this.#setHeight()
  }
  loadAddon(addon) {
    addon.activate(this)
    // The host may dispose of it before the terminal does.
    const end = addon.dispose
    this.#addons.set(addon, () => end.call(addon))
    addon.dispose = () => { this.#addons.delete(addon); end.call(addon) }
  }
  dispose() {
    if (this.#closed) return
    for (const end of this.#addons.values()) end()
    this.#closed = true
    this.#waiting = []
    this.#term?.close()
    this.#element.remove()
  }

  // ---- Options
  #options = new Proxy(this.#shown, { set: (_, name, value) => { this.#change(name, value); return true } })
  get options() { return this.#options }
  set options(given) { for (const [name, value] of Object.entries(given)) this.#options[name] = value }
  #change(name, value) {
    const all = this.#shown
    if (name === 'cols' || name === 'rows') throw new Error(`The option ${name} can only be given to the constructor`)
    // `options` goes on showing what is so.
    if (!(name in OPTIONS)) return warn(`the option ${name}`)
    if (name === 'scrollback' && this.#started && value !== all.scrollback) return warn('changing the option scrollback once the terminal is there')
    if (name in FIXED && value !== undefined && value !== FIXED[name] && !(doesNothing(value) && doesNothing(FIXED[name]))) return warn(`the option ${name}: ${JSON.stringify(value)}`)
    if (name === 'linkHandler' && value?.allowNonHttpProtocols) warn('linkHandler.allowNonHttpProtocols')
    all[name] = value === undefined ? OPTIONS[name] : value
    if (name === 'linkHandler') this.#setLinks()
    else if (name === 'disableStdin') this.#setInput()
    else if (NATIVE[name] && name !== 'scrollback') this.#give(NATIVE[name](all[name]))
    else if (name === 'scrollback') this.#given.history = all.scrollback
  }
  #give(more) {
    Object.assign(this.#given, more)
    if (this.#term) this.#term.setOptions(more); else if (this.#started) Object.assign(this.#late, more)
  }
  // A host that listens to keys hears them also with `disableStdin`, so then they are only dropped at the end.
  // A tap needs no keyboard on the screen then.
  #setInput() { const off = this.#shown.disableStdin; this.#give({ readOnly: off && !this.#events.key.heard, touchKeyboard: !off }) }
  #setLinks() {
    const h = this.#shown.linkHandler, w = this.#web, enter = h?.hover ?? w?.hover, leave = h?.leave ?? w?.leave
    let at = null
    this.#give({
      onLink: h ? (uri, e) => h.activate(e, uri) : w?.open ? (uri, e) => w.open(e, uri) : undefined,
      onLinkHover: enter || leave ? (uri) => { if (at !== null) leave?.(this.#moved, at); at = uri; if (uri !== null) enter?.(this.#moved, uri) } : undefined,
    })
  }

  // ---- Size
  get cols() { return this.#size.cols }
  get rows() { return this.#size.rows }
  resize(columns, rows) {
    const size = { cols: whole(columns, 2), rows: whole(rows, 1) }
    if (this.#closed) return
    this.#fitted = false
    this.#resized(size)
    this.#term?.resize(size.cols, size.rows)
  }
  #resized({ cols, rows }) {
    if (cols === this.cols && rows === this.rows) return
    this.#size = { cols, rows }
    this.#setHeight()
    this.#events.resize.fire({ cols, rows })
  }
  #cell() {
    if (this.#term) return this.#term.cell
    const { w, h } = measured(withDefaults(this.#given)).cell
    return { width: w, height: h }
  }
  #setHeight() { if (this.#opened) this.#element.style.height = `${this.rows * this.#cell().height + room(this.#element).above}px` }
  #proposed() {
    const parent = this.#element.parentElement
    if (!parent || this.#closed) return undefined
    const all = room(parent), mine = room(this.#element), cell = this.#cell()
    if (!all.height || !mine.width) return undefined
    // What a scroll bar takes away.
    const probe = document.createElement('div')
    probe.className = 'bt-pane'
    this.#element.append(probe)
    const bar = probe.offsetWidth - probe.clientWidth
    probe.remove()
    return { cols: Math.max(2, Math.floor((mine.width - bar) / cell.width)), rows: Math.max(1, Math.floor((all.height - mine.above) / cell.height)) }
  }
  #fit() {
    const size = this.#proposed()
    if (size) this.resize(size.cols, size.rows)
    this.#fitted = true
  }
  // Fingers and fonts change the cells without the host. One that fits its terminal wants that then, too.
  #cellChanged() {
    if (!this.#term) return
    const { width, height } = this.#term.cell, now = `${width} ${height}`
    if (now === this.#cellWas) return
    this.#cellWas = now
    if (this.#fitted) this.#fit()
    this.#setHeight()
  }

  // ---- Output
  write(data, callback) {
    if (typeof data !== 'string' && !(data instanceof Uint8Array)) throw new TypeError('write() takes a string or a Uint8Array')
    const out = this.#shown.convertEol ? withReturns(data) : data
    this.#do((term) => term.write(out, () => { if (this.#closed) return; this.#parsed(); callback?.() }))
  }
  writeln(data, callback) { this.write(data); this.write('\r\n', callback) }
  // Fire onWriteParsed at most once per animation frame.
  #parsed() {
    if (this.#telling || !this.#events.parsed.heard) return
    this.#telling = true
    const tell = () => { this.#telling = false; if (!this.#closed) this.#events.parsed.fire() }
    if (document.hidden) setTimeout(tell); else requestAnimationFrame(tell)
  }
  clear() { this.#do((term) => term.clear()) }
  // CAN ends whatever sequence was cut.
  reset() { this.#do((term) => term.write('\x18\x1bc\x1b[3J')) }
  // It draws by itself.
  refresh() {}
  clearTextureAtlas() {}

  // ---- Input
  #say(bytes, from) {
    const off = this.#shown.disableStdin
    let text
    // Non-UTF-8 bytes (such as legacy mouse reports past column 95) go to onBinary.
    try { text = utf8.decode(bytes) } catch { if (!off) this.#events.binary.fire(Array.from(bytes, (b) => String.fromCharCode(b)).join('')); return }
    const key = from === 'user' && this.#key
    if (key) { this.#key = null; this.#events.key.fire({ key: text, domEvent: key }) }
    if (!off) this.#events.data.fire(text)
  }
  #hearKey(e) {
    const takes = this.#keep?.(e) !== false
    if (e.type !== 'keydown') { this.#released = e; return takes }
    this.#key = takes && !SILENT.test(e.key) ? e : null
    return takes
  }
  attachCustomKeyEventHandler(handler) { this.#keep = handler }
  input(data, wasUserInput = true) {
    if (wasUserInput) this.#do((term) => { this.#key = null; term.type(data) }); else if (!this.#shown.disableStdin && !this.#closed) this.#events.data.fire(data)
  }
  paste(data) { this.#do((term) => { this.#key = null; term.paste(data) }) }
  focus() { if (this.#term) this.#term.focus(); else this.#focusFrom = document.activeElement }
  blur() { this.#focusFrom = null; if (this.#element.contains(document.activeElement)) document.activeElement.blur() }

  // ---- Selecting and scrolling
  hasSelection() { return !!this.#term?.state.selected }
  getSelection() { return this.#term?.selection() ?? '' }
  getSelectionPosition() {
    const s = this.#term?.state.selected
    return s ? { start: { x: s.from.col, y: s.from.row }, end: { x: s.to.col + 1, y: s.to.row } } : undefined
  }
  clearSelection() { this.#do((term) => term.clearSelection()) }
  select(column, row, length) {
    this.#do((term) => { const last = column + Math.max(1, length) - 1; term.select({ row, col: column }, { row: row + Math.floor(last / this.cols), col: last % this.cols }) })
  }
  selectAll() { this.#do((term) => term.selectAll()) }
  selectLines(start, end) { this.#do((term) => term.select({ row: Math.max(0, start), col: 0 }, { row: Math.min(end, term.state.rows - 1), col: this.cols - 1 })) }
  scrollLines(amount) { this.#do((term) => term.scrollLines(amount)) }
  scrollPages(pages) { this.#do((term) => term.scrollPages(pages)) }
  scrollToTop() { this.scrollToLine(0) }
  scrollToBottom() { this.#do((term) => term.toLatest()) }
  scrollToLine(line) { this.#do((term) => term.toRow(line)) }

  // ---- Reading
  #buffers() {
    const state = () => this.#term?.state ?? { rows: this.rows, top: 0, cursor: { row: 0, col: 0 }, fullScreen: false }
    // Only the one that is shown can be read.
    const one = (type) => {
      const at = () => { const s = state(); if (s.fullScreen !== (type === 'alternate')) throw missing(`reading buffer.${type} while the other one is shown`); return s }
      return {
        type,
        get cursorX() { return at().cursor.col },
        get cursorY() { const s = at(); return s.cursor.row - s.rows + term.rows },
        get viewportY() { return at().top },
        get baseY() { return at().rows - term.rows },
        get length() { return at().rows },
        getLine: (y) => { at(); const row = this.#term ? this.#term.row(y) : y >= 0 && y < this.rows ? { text: '', columns: [0], wrapped: false } : null; return row ? lineOf(row, this.cols) : undefined },
        getNullCell() { throw missing('buffer.getNullCell()') },
      }
    }
    const term = this, normal = one('normal'), alternate = one('alternate')
    return { get active() { return state().fullScreen ? alternate : normal }, normal, alternate, get onBufferChange() { throw missing('buffer.onBufferChange') } }
  }
}

const lineOf = ({ text, columns, wrapped }, cols) => {
  const end = columns.at(-1)
  return {
    isWrapped: wrapped, length: cols,
    translateToString(trimRight = false, from = 0, to = cols) {
      let out = ''
      for (let i = 0; i < text.length; i++) if (columns[i] >= from && columns[i] < to) out += text[i]
      return trimRight ? out : out + ' '.repeat(Math.max(0, to - Math.max(from, end)))
    },
    getCell(x) {
      if (x < 0 || x >= cols) return undefined
      let chars = ''
      for (let i = 0; i < text.length; i++) if (columns[i] === x) chars += text[i]
      // A column without a character is the second half of a wide one, or was never written.
      const next = chars ? columns.find((c) => c > x) : x < end ? x : x + 1, cell = { getChars: () => chars, getCode: () => [...chars].at(-1)?.codePointAt(0) ?? 0, getWidth: () => next - x }
      return new Proxy(cell, { get: (all, name) => { if (typeof name === 'string' && !(name in all)) throw missing(`a cell's ${name}()`); return all[name] } })
    },
  }
}

// Characters are as wide as in today's Unicode, joined emoji included. That is what the add-ons for it are for.
const widths = () => {
  let version = '15-graphemes'
  return {
    versions: ['11', '15', '15-graphemes'], register() {},
    get activeVersion() { return version },
    set activeVersion(v) { if (!this.versions.includes(v)) throw missing(`unicode.activeVersion ${v}`); version = v },
  }
}

for (const name of ['attachCustomWheelEventHandler', 'deregisterCharacterJoiner', 'markers', 'modes', 'onCursorMove', 'onLineFeed', 'onRender', 'parser', 'registerCharacterJoiner', 'registerDecoration', 'registerLinkProvider', 'registerMarker']) {
  Object.defineProperty(Terminal.prototype, name, { get() { throw missing(`terminal.${name}`) } })
}
Object.defineProperty(Terminal.prototype, '_core', { get() { throw missing('add-ons and pages that reach into the inside of xterm.js (terminal._core)') } })
Object.defineProperty(Terminal, 'strings', { get() { throw missing('Terminal.strings') } })

export class FitAddon {
  #in = null
  activate(terminal) { this.#in = inside(terminal) }
  dispose() { this.#in = null }
  fit() { this.#in?.fit() }
  proposeDimensions() { return this.#in?.proposed() }
}

export class AttachAddon {
  #socket; #both; #ends = []
  constructor(socket, { bidirectional = true } = {}) { this.#socket = socket; this.#both = bidirectional; socket.binaryType = 'arraybuffer' }
  activate(terminal) {
    const socket = this.#socket, stop = new AbortController(), send = (data) => { if (socket.readyState === WebSocket.OPEN) socket.send(data) }
    socket.addEventListener('message', ({ data }) => terminal.write(typeof data === 'string' ? data : new Uint8Array(data)), { signal: stop.signal })
    for (const name of ['close', 'error']) socket.addEventListener(name, () => this.dispose(), { signal: stop.signal })
    this.#ends = [{ dispose: () => stop.abort() }]
    if (this.#both) this.#ends.push(terminal.onData(send), terminal.onBinary((text) => send(Uint8Array.from(text, (c) => c.charCodeAt(0)))))
  }
  dispose() { for (const end of this.#ends.splice(0)) end.dispose() }
}

export class SearchAddon {
  #in = null; #last = ''; #results = emitter(); #ends = null
  onDidChangeResults = this.#results.on
  activate(terminal) { this.#in = inside(terminal); this.#ends = this.#in.found.on(({ index, count }) => this.#results.fire({ resultIndex: index, resultCount: count })) }
  dispose() { this.#ends?.dispose(); this.#in = null }
  #go(text, { regex = false, wholeWord = false, caseSensitive = false, incremental = false } = {}, by) {
    const term = this.#in?.term(), how = { pattern: regex, wholeWord, matchCase: caseSensitive }, now = JSON.stringify([text, how])
    if (!term) return false
    const again = now === this.#last && !incremental
    this.#last = now
    const { count, searching = false } = again ? term.findNext(by) : term.find(text, how)
    // It may still find some.
    return count > 0 || searching
  }
  findNext(text, options) { return this.#go(text, options, 1) }
  findPrevious(text, options) { return this.#go(text, options, -1) }
  clearDecorations() { this.#last = ''; this.#in?.term()?.clearFind() }
  clearActiveDecoration() { throw missing('SearchAddon.clearActiveDecoration()') }
}

// Links are found without it. It says what they do.
export class WebLinksAddon {
  #in = null; #web
  constructor(open, { hover, leave, urlRegex } = {}) {
    if (urlRegex) warn("WebLinksAddon's urlRegex")
    this.#web = { open, hover, leave }
  }
  activate(terminal) { this.#in = inside(terminal); this.#in.links(this.#web) }
  dispose() { this.#in?.links(null); this.#in = null }
}

const decoder = new TextDecoder()
export class SerializeAddon {
  #in = null
  activate(terminal) { this.#in = inside(terminal) }
  dispose() { this.#in = null }
  serialize({ scrollback, ...more } = {}) {
    for (const [name, value] of Object.entries(more)) if (value) throw missing(`serialize() with ${name}`)
    const term = this.#in?.term()
    return term ? decoder.decode(term.save(scrollback)) : ''
  }
  serializeAsHTML({ scrollback, onlySelection, range } = {}) {
    if (range) throw missing('serializeAsHTML() with range')
    const term = this.#in?.term()
    return term ? onlySelection ? term.selectionHtml() : term.html(scrollback) : ''
  }
}
