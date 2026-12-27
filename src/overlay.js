// What lies over the text: selection, cursor, and marks beside prompts. The handles, links and
// matches are drawn by their own parts, with `boxes`.
import { make } from './dom.js'
import { trail } from './trail.js'

const SHAPES = ['block', 'under', 'bar']
// A cursor stops blinking when nobody has typed or come back for this long, so that the computer can rest.
const BLINKS = 12000
// Half-period of a blink in ms (visible, then hidden), matching `bt-blink` in terminal.css.
const BLINK_HALF = 550
// Marks need this much room beside the text.
const MARK_ROOM = 8

export function overlay(t) {
  const { o, core, layout } = t, { over, stage } = t.el
  const picks = [0, 1, 2].map(() => make('div', 'bt-pick', over)), cursor = make('div', 'bt-cursor', over, { 'aria-hidden': 'true' })
  const tail = trail({ make, stage }), resting = t.timer(), turning = t.timer(), calm = matchMedia('(prefers-reduced-motion: reduce)'), marks = []
  let activeAt = performance.now(), wroteAt = activeAt, cursorAt = '', cursorLook = ''

  // The corners that are the shape's own, and not where two boxes meet, are round.
  const corners = (list) => {
    const inside = (row, col) => list.some((r) => row >= r.top && row <= r.bottom && col >= r.left && col < r.right)
    const radius = (row, col, down, right) => (inside(row + down, col) || inside(row, col + right) ? 0 : layout.cell.round / layout.cell.dpr)
    return list.map((r) => [
      radius(r.top, r.left, -1, -1),
      radius(r.top, r.right - 1, -1, 1),
      radius(r.bottom, r.right - 1, 1, 1),
      radius(r.bottom, r.left, 1, -1),
    ].map((n) => `${n}px`).join(' '))
  }
  // Lays up to three boxes over the cells from one to another: the rest of the first row, whole
  // rows, and the start of the last; or one rectangle. Whole rows go from column `first` up to `cols`.
  const boxes = (els, ends, cols, block = false, first = 0) => {
    const box = (top, left, bottom, right) => ({ top, left, bottom, right })
    let list = []
    if (ends) {
      const [a, b] = ends
      if (block) list = [box(a.place, Math.min(a.col, b.col), b.place, Math.max(a.col, b.col) + 1)]
      else if (a.place === b.place) list = [box(a.place, a.col, b.place, b.col + 1)]
      else list = [
        box(a.place, a.col, a.place, cols),
        box(a.place + 1, first, b.place - 1, cols),
        box(b.place, first, b.place, b.col + 1),
      ].filter((r) => r.bottom >= r.top)
    }
    const round = corners(list), { w, h } = layout.cell
    els.forEach((el, i) => {
      const r = list[i]
      el.hidden = !r
      if (!r) return
      const p = layout.at(r.top, r.left)
      el.style.cssText = `left:${p.x}px;top:${p.y}px;width:${(r.right - r.left) * w}px;height:${(r.bottom - r.top + 1) * h}px;border-radius:${round[i]}`
    })
  }
  const drawMarks = (s, { top, count }) => {
    const list = o.commandMarks && !s.alt && o.paddingX >= MARK_ROOM ? core.prompts(top, count).filter((p) => p.failed !== null) : []
    while (marks.length < list.length) marks.push(make('div', '', over))
    marks.forEach((el, i) => {
      const p = list[i]
      el.hidden = !p
      if (p) { el.className = p.failed ? 'bt-mark failed' : 'bt-mark'; el.style.top = `${layout.at(p.place, 0).y}px` }
    })
  }
  // The character under a block cursor, to draw it again on top. Several can be drawn as one.
  const under = (place, col) => {
    const r = core.runs(place).find((r) => col >= r.col && col < r.col + r.cols)
    if (!r) return ''
    const chars = [...r.text]
    return r.cols <= 2 && chars.length !== r.cols ? r.text : chars[col - r.col] ?? ''
  }
  const drawCursor = (s, x, y) => {
    cursor.hidden = !s.cursorShown
    if (!s.cursorShown) { tail.stop(); return }
    const { w, h } = layout.cell, p = layout.at(s.cursorPlace, s.cursorCol), wide = s.cursorWidth * w
    const focused = t.typing.focused, block = focused && s.cursorShape === 0, now = `${s.cursorPlace} ${s.cursorCol}`
    if (o.cursorTrail && block) tail.move({ x: p.x - x, y: p.y - y, w: wide, h }, now !== cursorAt); else tail.stop()
    cursorAt = now
    const look = `left:${p.x}px;top:${p.y}px;width:${wide}px`, rest = activeAt + BLINKS - performance.now(), blinks = focused && s.cursorBlinks && rest > 0
    // Draws once more when it is time to stop.
    if (blinks && !resting.running) resting.set(t.schedule, rest + 50)
    const name = `bt-cursor ${focused ? SHAPES[s.cursorShape] : 'away'}${blinks ? ' blinks' : ''}`, text = block ? under(s.cursorPlace, s.cursorCol) : ''
    if (look !== cursorLook) cursor.style.cssText = cursorLook = look
    if (cursor.className !== name) cursor.className = name
    if (cursor.textContent !== text) cursor.textContent = text
    t.typing.moveTo(p.x - x, p.y - y)
  }

  // Text that is selected or searched stays, to be read. Else it blinks for as long as the cursor, or after new output.
  const textBlinks = (s) => o.blinkText && !calm.matches && !s.hasPick && !t.finder.any && performance.now() - Math.max(activeAt, wroteAt) < BLINKS

  return {
    boxes,
    // Whether blinking text is hidden at the moment.
    hidesText: (s) => textBlinks(s) && (performance.now() - activeAt) % (2 * BLINK_HALF) >= BLINK_HALF,
    // Some is in view: schedule the next redraw when it switches between visible and hidden.
    blinkOn(s) { if (textBlinks(s)) turning.set(t.schedule, BLINK_HALF - (performance.now() - activeAt) % BLINK_HALF + 1) },
    wrote() { wroteAt = performance.now() },
    // Somebody typed or came back. The cursor is seen at once, and blinks anew.
    active() { activeAt = performance.now(); for (const a of cursor.getAnimations()) a.currentTime = 0 },
    // `x` and `y` are how far the pane is scrolled.
    draw(s, x, y, range) {
      drawMarks(s, range)
      drawCursor(s, x, y)
      const ends = s.hasPick && !t.painter.paintsPick ? [{ place: s.fromPlace, col: s.fromCol }, { place: s.toPlace, col: s.toCol }] : null
      boxes(picks, ends, s.cols, !!s.pickIsBlock)
    },
  }
}
