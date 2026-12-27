// Draws with page text: one element per row, with a span for every run. The page scrolls the rows
// itself, so rows beside the visible ones have to be ready before they come into view.
import { BOLD, ITALIC, JOINING, OVERLINED, OWN_GROUND, RIGHT_TO_LEFT, STRUCK, UNDERLINE } from './core.js'
import { css } from './theme.js'
import { make } from './dom.js'

const UNDERLINES = ['', 'underline', 'underline double', 'underline wavy', 'underline dotted', 'underline dashed']
// Rows are placed from an origin. Further from it than this, positions would lose precision.
const FAR = 50000

// The interface of a painter; gpu.js has the same.
//   scrolls      the page scrolls what it draws, and what lies over the text with it
//   paintsPick   it draws the selection
//   resized      the pane has another size
//   recolour     colours changed
//   remeasure    the font or the size of a cell changed
//   draw         brings the rows in view up to date
//   done         when what was drawn is on the screen
export function rowsPainter(t) {
  const { core, layout } = t, box = make('div', 'bt-rows')
  // Screen readers get the text from reader.js.
  box.setAttribute('aria-hidden', 'true')
  t.el.content.prepend(box)
  const shown = new Map() // place -> { el, id, gen, runs: [{ span, look, text }] }
  let origin = 0, boxTop = '', lastTop = 0, lastAt = 0

  const ruler = new OffscreenCanvas(1, 1).getContext('2d')
  const widthOf = (text, lines) => { ruler.font = layout.font(1, lines & BOLD, lines & ITALIC); return ruler.measureText(text).width }
  // How a run looks, as CSS. Blocks are areas of colour: as characters they would have thin gaps
  // between them.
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
    // Characters whose width the font decides differently get exactly their cells.
    if (/[^\x20-\x7e]/.test(text)) {
      style.push('overflow:hidden', `width:${cols * layout.cell.w}px`)
      // Slanted ones stick out of their cells.
      if (lines & ITALIC) style.push('box-sizing:content-box', 'padding:0 .25em', 'margin:0 -.25em', 'background-clip:content-box')
    }
    if (JOINING.test(text)) {
      // Drawn as a whole, and smaller if it needs more room than its cells.
      const room = cols * layout.cell.w, needs = widthOf(text, lines)
      style.push('letter-spacing:0', 'font-variant-ligatures:normal')
      if (RIGHT_TO_LEFT.test(text)) style.push('text-align:right')
      if (needs > room) style.push(`font-size:${100 * room / needs}%`)
    }
    return style.join(';')
  }
  // Elements are used again, and only touched where something changed.
  const fill = (row, place) => {
    const runs = core.runs(place)
    runs.forEach((run, i) => {
      const had = row.runs[i] ??= { span: make('span', '', row.el), look: '', text: '' }, look = lookOf(run)
      if (had.look !== look) had.span.style.cssText = had.look = look
      if (had.text !== run.text) had.span.textContent = had.text = run.text
    })
    for (const { span } of row.runs.splice(runs.length)) span.remove()
  }
  const forget = () => { for (const r of shown.values()) r.el.remove(); shown.clear() }

  return {
    name: 'rows', scrolls: true, paintsPick: false,
    resized() {}, recolour: forget, remeasure() { forget(); box.style.lineHeight = `${layout.cell.h}px` },
    draw(s, { top, count }) {
      // The faster the text moves, the more rows are made ready where it is going: what the next
      // three pictures may need, up to four screens. Behind it, half a screen is enough.
      const { h } = layout.cell, now = performance.now()
      const speed = (top - lastTop) / Math.max(8, now - lastAt)
      const ahead = Math.min(count * 4, Math.max(count, Math.ceil(Math.abs(speed) * 50)))
      const behind = Math.abs(speed) > 0.1 ? count >> 1 : count
      lastTop = top; lastAt = now
      const from = Math.max(s.dropped, top - (speed < 0 ? ahead : behind))
      const to = Math.min(layout.end(s), top + count + (speed > 0 ? ahead : behind))
      if (Math.abs(top - origin) > FAR) { forget(); origin = layout.base }
      // When old rows go, only the box moves, not every row in it.
      const at = `${(origin - layout.base) * h}px`
      if (at !== boxTop) box.style.top = boxTop = at
      for (const [place, r] of shown) if (place < from || place >= to) { r.el.remove(); shown.delete(place) }
      const keys = to > from ? core.rowKeys(from, to - from).slice() : []
      let next = null
      for (let place = to - 1; place >= from; place--) {
        const id = keys[(place - from) * 2], gen = keys[(place - from) * 2 + 1]
        let r = shown.get(place)
        if (!r) {
          const el = make('div', 'bt-row')
          el.style.top = `${(place - origin) * h}px`
          box.insertBefore(el, next)
          shown.set(place, r = { el, id: -1, gen: -1, runs: [] })
        }
        if (r.id !== id || r.gen !== gen) { fill(r, place); r.id = id; r.gen = gen }
        next = r.el
      }
    },
    async done() {},
    close() { box.remove() },
  }
}
