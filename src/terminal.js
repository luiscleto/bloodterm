// A terminal in an element. Output, sizes and options go in; typed bytes and events come out.
//
//   const term = await openTerminal(element, { onData(bytes) {}, onSize({ cols, rows }) {} })
//   term.write(bytes)
//
// terminal.d.ts describes the interface, options.js the options. This file puts the parts together
// and draws. A part is a function that gets `t`, what all share, and returns what the others may
// use. It owns its state and elements. Parts find each other in `t` when something happens, not
// while they are being made.
import { openCore } from './core.js'
import { lifetime, make } from './dom.js'
import { finder } from './find.js'
import { fontOf, layout } from './layout.js'
import { links } from './links.js'
import { mouse } from './mouse.js'
import { FIXED, checkOptions, settled, withDefaults } from './options.js'
import { output } from './output.js'
import { overlay } from './overlay.js'
import { pictures } from './pictures.js'
import { pinch } from './pinch.js'
import { program } from './program.js'
import { reader } from './reader.js'
import { rowsPainter } from './rows.js'
import { select } from './select.js'
import { applyTheme, css, themeOf } from './theme.js'
import { touch } from './touch.js'
import { typing } from './typing.js'

const encoder = new TextEncoder()
const NOT_SAVED = 'restore takes what save() gave, all of it and nothing else'
const PAINTERS = ['auto', 'gpu', 'rows']
// Options that change the size of a cell or of the text's area.
const MEASURED = ['fontFamily', 'fontSize', 'fontWeight', 'fontWeightBold', 'lineHeight', 'letterSpacing', 'paddingX', 'paddingY']
// What DECSCUSR calls the cursor's shapes when they don't blink; one less when they do.
const CURSORS = { block: 2, underline: 4, bar: 6 }
// A program that marks its updates (mode 2026) is drawn when one is complete, but never later than this, in ms.
const HELD_MOST = 1000, HELD_AGAIN = 50
// The first text waits no longer than this for its font and for the graphics card, in ms. Whatever
// is late is used as soon as it is there.
const FONTS_MOST = 300, CARD_MOST = 100
const within = (ms, work) => Promise.race([work, new Promise((r) => { setTimeout(r, ms) })])

export async function openTerminal(host, options = {}) {
  const o = withDefaults(options)
  // All at once: over a slow connection each of these takes a while.
  const fonts = Promise.all([[0, 0], [1, 0], [0, 1]].map(([bold, italic]) => document.fonts.load(fontOf(o, 1, bold, italic)))).catch(() => {})
  if (o.painter !== 'rows' && navigator.gpu) import('./gpu.js').then((m) => m.graphics()).catch(() => {})
  const core = await openCore(o), life = lifetime()
  const frame = make('div', 'bt', host, { role: 'group', 'aria-label': o.words.terminal }), stage = make('div', 'bt-stage', frame)
  const pane = make('div', 'bt-pane', stage), content = make('div', 'bt-content', pane), over = make('div', 'bt-over', content)
  const t = {
    o, core, listen: life.listen, timer: life.timer, button: life.button, get closed() { return life.closed },
    // The pane scrolls the content. Over the text lie elements that belong to cells; on the stage,
    // around the pane, those that stay where they are; on the frame, those of the whole terminal.
    el: { frame, stage, pane, content, over, foot: make('div', 'bt-foot', frame) },
    painter: null, draw: () => draw(), schedule: () => schedule(), setFontSize: (px) => { o.fontSize = px; remeasure() }, flush: (from) => flush(from), toPrompt: (below) => toPrompt(below),
  }
  t.layout = layout(t)
  t.reader = reader(t)
  t.typing = typing(t)
  t.overlay = overlay(t)
  t.links = links(t)
  t.select = select(t)
  t.finder = finder(t)
  t.program = program(t)
  t.touch = touch(t)
  pinch(t)
  t.mouse = mouse(t)
  t.pictures = pictures(t)
  over.prepend(t.pictures.above)
  const latest = t.button(t.el.foot, o.words.latest, (e) => { if (t.links.settled(e)) t.layout.toLatest() }, { name: 'bt-panel bt-pill bt-latest' })
  latest.hidden = true

  // ---- Drawing: once for each of the screen's pictures, and only when something changed.
  const stats = { draws: 0, drawMs: 0, worstMs: 0 }, holding = t.timer()
  let asked = false, looks = -1, backdrop = null, heldSince = 0, theme, dark
  const schedule = () => { if (!asked && !life.closed) { asked = true; requestAnimationFrame(() => { asked = false; draw() }) } }
  // Whether to wait for the rest of a program's update.
  const waits = (s, now) => {
    if (!s.holdsOutput || !stats.draws) { heldSince = 0; return false }
    heldSince ||= now
    if (now - heldSince >= HELD_MOST) return false
    holding.set(schedule, HELD_AGAIN)
    return true
  }
  const drawColors = (s) => {
    if (s.looks !== looks) {
      looks = s.looks
      t.painter.recolour()
      // A program can change these too.
      for (const [name, c] of Object.entries({ ink: s.inkColor, base: s.baseColor, cursor: s.cursorColor })) frame.style.setProperty(`--bt-${name}`, css(c))
    }
    // What is behind the text shows through, unless a program chose a background of its own.
    const image = s.baseColor === theme.base ? theme.backdrop ?? '' : ''
    if (image !== backdrop) frame.style.backgroundImage = backdrop = image
  }
  // Tells the host what changed since the last draw, so at most once for each picture.
  let picked = '', following = true, topmost = 0
  const tell = (s, range) => {
    const now = s.hasPick ? [s.fromPlace, s.fromCol, s.toPlace, s.toCol, s.pickIsBlock].join() : ''
    if (now !== picked) { picked = now; o.onSelection?.(!!now) }
    if (t.layout.follow !== following) { following = t.layout.follow; o.onFollowing?.(following) }
    const top = t.layout.follow ? s.dropped + s.kept - s.rows : range.top + (range.offset > 0.01 ? 1 : 0)
    if (top !== topmost) { topmost = top; o.onScroll?.(top - s.dropped) }
  }
  const draw = () => {
    if (life.closed || !t.painter || !t.layout.seen.height) return
    const now = performance.now(), s = core.state()
    if (waits(s, now)) return
    drawColors(s)
    pane.classList.toggle('program', !!s.scrollsItself)
    pane.classList.toggle('mouse', !!s.wantsMouse)
    pane.classList.toggle('pinched', o.pinchText)
    t.layout.place(s)
    // Read before anything else is written: afterwards the browser would have to lay out for it.
    const x = pane.scrollLeft, y = Math.max(0, pane.scrollTop), range = t.layout.range(y)
    const below = t.pictures.draw(s, range), { pick, pickStrength } = theme
    const pickColor = [(pick >> 16) / 255, (pick >> 8 & 255) / 255, (pick & 255) / 255, pickStrength]
    const blinks = t.painter.draw(s, range, { left: o.paddingX - x, pick: pickColor, through: below || !!backdrop, hides: t.overlay.hidesText(s) })
    if (blinks) t.overlay.blinkOn(s)
    // Over a canvas these have to move with what it shows.
    if (!t.painter.scrolls) over.style.transform = t.pictures.under.style.transform = `translate(${-x}px, ${-y}px)`
    t.overlay.draw(s, x, y, range)
    t.links.draw(s)
    t.finder.draw(s, range)
    latest.hidden = t.layout.follow || !!s.alt
    t.select.draw(s, x, y)
    t.reader.drawn()
    tell(s, range)
    const ms = performance.now() - now
    stats.draws++; stats.drawMs += ms; stats.worstMs = Math.max(stats.worstMs, ms)
  }
  const took = () => { t.links.wrote(); t.finder.changed(); flush(); t.reader.wrote(); t.overlay.wrote() }, incoming = output(core.write, took)
  // Hands on what the core has to say, and whether the user or the terminal says it. Every call that
  // can change something is followed by this.
  const flush = (from = 'terminal') => {
    const s = core.state(), { saidBytes, eventBytes } = s
    const said = saidBytes ? core.said() : null, events = eventBytes ? core.events() : []
    if (said && !t.program.holdsReplies(events)) o.onData?.(said, from)
    // If the host throws, the others are still heard: one can be tmux's end.
    const errors = []
    for (const e of events) try { t.program.hear(e) } catch (error) { errors.push(error) }
    schedule()
    if (errors.length) throw errors[0]
  }

  // ---- Painters
  // Only the last call counts: an earlier one may still wait for the graphics card.
  let calls = 0
  const usePainter = async (which) => {
    if (!PAINTERS.includes(which)) throw new TypeError(`painter is one of ${PAINTERS.join(', ')}`)
    const call = ++calls
    let next = null
    if (which !== 'rows' && navigator.gpu) {
      // Page text always works, so anything that goes wrong here leads there.
      try {
        const { gpuPainter } = await import('./gpu.js')
        next = await gpuPainter(t, () => usePainter('auto'))
      } catch (e) {
        console.warn('bloodterm: no WebGPU, using page text.', e)
      }
    }
    if (life.closed || call !== calls) { next?.close(); return t.painter?.name }
    paintWith(next ?? rowsPainter(t))
    return t.painter.name
  }
  const paintWith = (next) => {
    const was = t.painter?.name
    t.painter?.close()
    t.painter = next
    t.painter.remeasure()
    // Beside page text these lie in the content and scroll with it.
    if (t.painter.scrolls) {
      content.prepend(t.pictures.under)
      content.append(over)
      over.style.transform = t.pictures.under.style.transform = ''
    } else {
      pane.after(over)
      stage.prepend(t.pictures.under)
    }
    t.layout.measurePane()
    schedule()
    if (was && was !== t.painter.name) o.onPainter?.(t.painter.name)
  }

  // ---- Options that can change
  const setTheme = (next) => {
    theme = themeOf(o.theme = next, dark.matches)
    core.theme([theme.ink, theme.base, theme.cursor, ...theme.ansi])
    applyTheme(frame, theme)
    schedule()
  }
  const setCursor = () => {
    if (o.cursorStyle && !CURSORS[o.cursorStyle]) throw new TypeError(`cursorStyle is one of ${Object.keys(CURSORS).join(', ')}`)
    if (o.cursorStyle || o.cursorBlink !== undefined) {
      const shape = CURSORS[o.cursorStyle ?? 'block'] - (o.cursorBlink ? 1 : 0)
      core.cursor(shape)
    }
  }
  // As in CSS, letters that are spaced out don't join.
  const setJoins = () => core.joins(o.joinLetters, o.ligatures && !o.letterSpacing)
  const remeasure = () => { t.layout.measure(); t.painter?.remeasure(); t.layout.refit() }
  // Fonts come at any time, also while the page is being laid out anew, as when a phone is turned. Only
  // cells of another size are a reason to look what fits now.
  const fontCame = () => {
    const was = t.layout.cell
    t.layout.measure()
    t.painter?.remeasure()
    if (t.layout.cell.dw !== was.dw || t.layout.cell.dh !== was.dh) t.layout.refit(); else schedule()
  }
  const setOptions = (more) => {
    checkOptions(more)
    for (const k of FIXED) if (k in more) throw new TypeError(`${k} can't change once the terminal is open`)
    const { theme: next, ...rest } = more, has = (...names) => names.some((k) => k in more)
    Object.assign(o, settled(rest))
    if ('theme' in more) setTheme(next)
    if (has('minimumContrast')) core.contrast(o.minimumContrast)
    if (has('cursorStyle', 'cursorBlink')) setCursor()
    if (has('touchKeyboard')) t.typing.setKeyboard()
    if (has('joinLetters', 'ligatures', 'letterSpacing')) setJoins()
    if (has('pictures')) core.allowPictures(o.pictures)
    if (has('programCopies')) core.allowCopies(o.programCopies)
    if (has(...MEASURED)) remeasure(); else if (has('autofit')) t.layout.refit(); else schedule()
  }

  const write = t.write = (b, done) => {
    const bytes = typeof b === 'string' ? encoder.encode(b) : b
    if (!life.closed && (bytes.length || done)) incoming.add(bytes, done)
  }
  const toPrompt = (below) => { const place = core.prompt(t.layout.topPlace(), below); if (place === null) return false; t.layout.goTo(place); return true }
  const { layout: l, typing: keys, select: picks, finder: found } = t
  const term = {
    write,
    get waiting() { return incoming.waiting },
    element: frame,
    get size() { const { cols, rows } = core.state(); return { cols, rows } },
    get fits() { return l.fits },
    get cell() { return { width: l.cell.w, height: l.cell.h } },
    resize: l.resize, refit: l.refit,

    // The host counts rows from the oldest that is kept. Rows may have gone since the view was drawn.
    get state() {
      const s = core.state(), spot = (place, col) => ({ row: place - s.dropped, col })
      return {
        rows: s.kept, top: l.follow ? s.kept - s.rows : Math.max(0, Math.min(s.kept - s.rows, l.topPlace() - s.dropped)), cursor: spot(s.cursorPlace, s.cursorCol), fullScreen: !!s.alt, wantsMouse: !!s.wantsMouse,
        selected: s.hasPick ? { from: spot(s.fromPlace, s.fromCol), to: spot(s.toPlace, s.toCol) } : null,
      }
    },
    row(n) { const s = core.state(); return n >= 0 && n < s.kept ? core.row(s.dropped + n) : null },
    clear() { core.clear(); took(); t.finder.moved(); l.toLatest() },

    focus: keys.focus,
    key(name, held = 0) { keys.press(name, held | keys.modifiers); keys.hold(0) },
    type: keys.send, paste: keys.paste, stopGlide: core.finger.stop,
    holdModifiers: keys.hold, get modifiers() { return keys.modifiers },

    selection: core.picked, selectionHtml: core.pickedHtml,
    select(from, to) {
      const { dropped } = core.state(), spot = ({ row, col }) => ({ place: dropped + row, col })
      core.pick.from(spot(from)); core.pick.to(spot(to))
      picks.byTouch = false; schedule()
    },
    selectAll: picks.all, clearSelection: picks.clear, copy: picks.copy,
    selectOutput(place = l.topPlace()) { const ok = core.pick.output(place); if (ok) picks.byTouch = false; schedule(); return ok },

    find: found.find, findNext: (by = 1) => found.step(by), clearFind: found.clear, openFind: found.open, closeFind: found.close,

    get following() { return l.follow }, toLatest: l.toLatest,
    scrollLines: (n) => l.goTo(l.topPlace() + n), scrollPages: (n) => l.goTo(l.topPlace() + n * Math.max(1, l.whole() - 1)),
    toRow(n) { const s = core.state(); l.place(s); l.goTo(s.dropped + n) },
    toPrompt: (by) => toPrompt(by > 0),

    text: core.text, output: core.output, html: core.html,
    save(lines) { incoming.finish(); return core.save(lines) },
    restore(saved) {
      if (life.closed) return
      if (!core.restore(saved)) throw new TypeError(NOT_SAVED)
      incoming.end(); took(); t.finder.moved()
    },

    setOptions, setTheme, get theme() { return theme },
    usePainter, get painter() { return t.painter?.name },
    close() {
      if (life.closed) return
      life.end(); incoming.end(); t.finder.end(); sizes?.disconnect(); inner?.disconnect(); picks.endEdge(); t.pictures.close(); t.painter?.close(); core.close(); frame.remove()
    },
    // For tests and measuring; not part of the interface.
    debug: {
      stats, pane, state: () => ({ ...core.state() }), memory: core.memory,
      rowText: (i) => core.line(l.range().top + i),
      async drawNow() { draw(); await t.painter.done() },
    },
  }
  let sizes, inner
  try {
    dark = matchMedia('(prefers-color-scheme: dark)')
    t.listen(dark, 'change', () => setTheme(o.theme))
    setTheme(o.theme)
    core.contrast(o.minimumContrast)
    setJoins()
    core.allowPictures(o.pictures)
    core.allowCopies(o.programCopies)
    core.showsTmux(!!o.onTmux)
    setCursor()
    // With whatever font there is. Listeners need sizes from the start.
    l.measure()
    await within(FONTS_MOST, fonts)
    if (life.closed) return term
    l.measure()
    // A font that is late, or a part of it for characters that weren't there at the start.
    t.listen(document.fonts, 'loadingdone', fontCame)
    const painting = usePainter(o.painter)
    await (o.painter === 'auto' ? within(CARD_MOST, painting) : painting)
    if (life.closed) return term
    if (!t.painter) paintWith(rowsPainter(t))
    sizes = new ResizeObserver(l.refit)
    sizes.observe(frame)
    // It gets smaller by itself when a bar to scroll sideways comes, and larger when that goes. That is no
    // reason to fit the columns and rows again: the host may have set them.
    inner = new ResizeObserver(() => { l.measurePane(); schedule() })
    inner.observe(pane)
    // When the page is zoomed, or moves to another screen.
    const watchDots = () => t.listen(matchMedia(`(resolution: ${devicePixelRatio}dppx)`), 'change', () => { remeasure(); watchDots() }, { once: true })
    watchDots()
    l.refit()
  } catch (e) { term.close(); throw e }
  return term
}
