// Draws with page text: one element per row, with a span for every run. The page scrolls the rows
// itself, so rows beside the visible ones have to be ready before they come into view.
import { BLINK, BOLD, ITALIC, JOINING, OVERLINED, OWN_GROUND, RIGHT_TO_LEFT, SIGNS, STRUCK, UNDERLINE } from './core.js'
import { css } from './theme.js'
import { make } from './dom.js'

const UNDERLINES = ['', 'underline', 'underline double', 'underline wavy', 'underline dotted', 'underline dashed']
// Rows are placed from an origin. Further from it than this, positions would lose precision.
const FAR = 50000
// Text that has moved by itself rests when it hasn't for this long, in ms.
const REST = 120

// The interface of a painter; gpu.js has the same.
//   scrolls      the page scrolls what it draws, and what lies over the text with it
//   paintsPick   it draws the selection
//   resized      the pane has another size
//   recolour     colours changed
//   remeasure    the font or the size of a cell changed
//   draw         brings the rows in view up to date, and returns whether text in them blinks
//   done         when what was drawn is on the screen
export function rowsPainter(t) {
  const { o, core, layout } = t, box = make('div', 'bt-rows')
  // Screen readers get the text from reader.js.
  box.setAttribute('aria-hidden', 'true')
  t.el.content.prepend(box)
  const shown = new Map() // place -> { el, id, gen, cursor, blinks, runs: [{ span, look, name, text }] }
  const resting = t.timer()
  let origin = 0, boxTop = '', hidden = false, lastTop = 0, lastAt = 0

  const ruler = new OffscreenCanvas(1, 1).getContext('2d')
  const widthOf = (text, lines) => { ruler.font = layout.font(1, lines & BOLD, lines & ITALIC); return ruler.measureText(text).width }
  // How a run looks, as CSS, and whether it needs a box, for a width of its own or all of the cells'
  // height. Text without one is laid out much faster. Blocks are areas of colour: as characters they
  // would have thin gaps between them.
  const lookOf = ({ ink, ground, lines, line, cols, text }) => {
    const underline = lines & UNDERLINE, block = !underline && !(lines & (STRUCK | OVERLINED)) && /^(█+|▀+|▄+)$/.test(text) ? text[0] : ''
    const style = [`color:${css(ink)}`]
    if (!(ground & OWN_GROUND)) style.push(`background-color:${css(ground)}`)
    if (block) {
      const gradient = block === '█'
        ? 'currentColor,currentColor'
        : `to ${block === '▀' ? 'bottom' : 'top'},currentColor 50%,transparent 50%`
      style.push('-webkit-text-fill-color:transparent', `background-image:linear-gradient(${gradient})`)
    }
    if (lines & OVERLINED) style.push('box-shadow:inset 0 1px')
    if (underline || lines & STRUCK) style.push(`text-decoration:${UNDERLINES[underline]} ${lines & STRUCK ? 'line-through' : ''} ${css(line)}`)
    if (lines & BOLD) style.push('font-weight:var(--bt-bold)')
    if (lines & ITALIC) style.push('font-style:italic')
    const other = /[^\x20-\x7e]/.test(text), boxed = other || !(ground & OWN_GROUND) || !!(lines & (OVERLINED | SIGNS))
    // Characters whose width the font decides differently get exactly their cells.
    if (other) {
      style.push('overflow:hidden', `width:${cols * layout.cell.w}px`)
      // Slanted ones stick out of their cells.
      if (lines & ITALIC) style.push('box-sizing:content-box', 'padding:0 .25em', 'margin:0 -.25em', 'background-clip:content-box')
    }
    // Exactly as wide as its cells, however the font joins them. Only as features do they join in every
    // browser: letter-spacing, which fits the font to the cells, turns ligatures off.
    if (lines & SIGNS) style.push('font-variant-ligatures:normal', 'font-feature-settings:"calt","liga"', `width:${cols * layout.cell.w}px`)
    if (JOINING.test(text)) {
      // Drawn as a whole, and smaller if it needs more room than its cells.
      const room = cols * layout.cell.w, needs = widthOf(text, lines)
      style.push('letter-spacing:0', 'font-variant-ligatures:normal', 'font-kerning:auto')
      if (RIGHT_TO_LEFT.test(text)) style.push('text-align:right')
      if (needs > room) style.push(`font-size:${100 * room / needs}%`)
    }
    return { look: style.join(';'), boxed }
  }
  // Elements are used again, and only touched where something changed.
  const fill = (row, place) => {
    const runs = core.runs(place)
    row.blinks = false
    runs.forEach((run, i) => {
      const had = row.runs[i] ??= { span: make('span', '', row.el), look: '', name: '', text: '' }, { look, boxed } = lookOf(run), name = `${boxed ? 'bt-box' : ''}${run.lines & BLINK ? ' blinks' : ''}`
      if (run.lines & BLINK) row.blinks = true
      if (had.name !== name) had.span.className = had.name = name
      if (had.look !== look) had.span.style.cssText = had.look = look
      if (had.text !== run.text) had.span.textContent = had.text = run.text
    })
    for (const { span } of row.runs.splice(runs.length)) span.remove()
  }
  const forget = () => { box.replaceChildren(); shown.clear() }

  return {
    name: 'rows', scrolls: true, paintsPick: false,
    resized() {}, recolour: forget, remeasure() { forget(); box.style.lineHeight = `${layout.cell.h}px` },
    draw(s, { top, count }, { hides }) {
      // The faster the text moves, the more rows are made ready where it is going: what the next
      // three pictures may need, up to four screens. Behind it, half a screen is enough.
      const { h } = layout.cell, now = performance.now()
      const moved = top !== lastTop, speed = (top - lastTop) / Math.max(8, now - lastAt)
      const ahead = Math.min(count * 4, Math.max(count, Math.ceil(Math.abs(speed) * 50)))
      const behind = Math.abs(speed) > 0.1 ? count >> 1 : count
      lastTop = top; lastAt = now
      const from = Math.max(s.dropped, top - (speed < 0 ? ahead : behind))
      const to = Math.min(layout.end(s), top + count + (speed > 0 ? ahead : behind))
      if (Math.abs(top - origin) > FAR) { forget(); origin = layout.base }
      // When old rows go, only the box moves, not every row in it.
      const at = `${(origin - layout.base) * h}px`
      if (at !== boxTop) box.style.top = boxTop = at
      // While output moves the text by itself, the next picture replaces most rows. Those out of view
      // are made when it rests.
      const flows = moved && layout.follow && !layout.touching && !layout.moving()
      if (flows) resting.set(t.schedule, REST)
      const spare = []
      for (const [place, r] of shown) if (place < from || place >= to) { spare.push(r); shown.delete(place) }
      const keys = to > from ? core.rowKeys(from, to - from).slice() : []
      let blinks = false
      for (let place = to - 1; place >= from; place--) {
        const id = keys[(place - from) * 2], gen = keys[(place - from) * 2 + 1]
        let r = shown.get(place)
        if (!r) {
          if (flows && place < top) continue
          r = spare.pop() ?? { el: make('div', 'bt-row', box), blinks: false, runs: [] }
          r.el.style.top = `${(place - origin) * h}px`
          r.id = -1
          shown.set(place, r)
        }
        // Signs under the cursor are drawn apart.
        const cursor = o.ligatures && s.cursorShown && place === s.cursorPlace ? s.cursorCol : -1
        if (r.id !== id || r.gen !== gen || r.cursor !== cursor) { fill(r, place); r.id = id; r.gen = gen; r.cursor = cursor }
        if (r.blinks && place >= top && place < top + count) blinks = true
      }
      for (const r of spare) r.el.remove()
      if (hidden !== (blinks && hides)) box.classList.toggle('hides', hidden = blinks && hides)
      return blinks
    },
    async done() {},
    close() { resting.clear(); box.remove() },
  }
}
