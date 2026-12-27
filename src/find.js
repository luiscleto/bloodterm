// Finding text: the matches in view get a colour, one of them is the current one, and all are
// marked beside the scroll bar.
import { make } from './dom.js'
import { findBar } from './findbar.js'

// Output may keep coming, so matches are looked up again only this long after it, in ms.
const AFTER_OUTPUT = 250
// Marks beside the scroll bar: more than these couldn't be told apart.
const MOST_MARKS = 8192
// A match can start this many rows above the view and still reach into it.
const REACH = 8

export function finder(t) {
  const { o, core, layout } = t, { over, frame } = t.el, later = t.timer(), pool = []
  const ruler = make('canvas', 'bt-ruler', frame, { 'aria-hidden': 'true' })
  ruler.hidden = true
  // `ruled` says what the ruler shows; null draws it again.
  let text = '', how = {}, count = 0, wrong = false, index = -1, current = null, ruled = null

  const result = () => (wrong ? { count, index, wrong } : { count, index })
  const look = () => { count = core.find(text, how); wrong = count < 0; if (wrong) count = 0 }
  const settle = () => { current = index < 0 ? null : core.match(index); ruled = null; bar.tell(result()); o.onFind?.(result()) }
  // The number of the match at or after a cell.
  const from = (place, col) => {
    const near = core.found(place, 512)
    return near.find((m) => m.place > place || m.col >= col)?.index ?? (near.length ? near.at(-1).index + 1 : count)
  }
  const again = () => {
    const was = current
    look()
    // The one that was current still is, if it is still there.
    if (!count) index = -1
    else index = Math.min(was ? from(was.place, was.col) : count - 1, count - 1)
    settle()
    t.schedule()
  }

  const drawRuler = (first, end) => {
    const h = layout.seen.height + 2 * o.paddingY, key = count ? `${first} ${end} ${h}` : ''
    if (key === ruled) return
    ruled = key
    ruler.hidden = !key
    if (!key) return
    const style = getComputedStyle(frame), g = ruler.getContext('2d')
    ruler.width = 12; ruler.height = h * 2
    const y = (place) => Math.floor((place - first) / (end - first) * (h * 2 - 4))
    g.fillStyle = style.getPropertyValue('--bt-match')
    for (const m of core.found(first, MOST_MARKS)) g.fillRect(4, y(m.place), 8, 3)
    g.fillStyle = style.getPropertyValue('--bt-accent')
    if (current) g.fillRect(0, y(current.place) - 2, 12, 7)
  }
  const drawMatches = (s, { top, count: rows }) => {
    let used = 0
    const { w, h } = layout.cell
    for (const m of count ? core.found(Math.max(0, top - REACH), 1024) : []) {
      if (m.place >= top + rows) break
      // One that goes on in the next row is one box per row.
      for (let place = m.place, col = m.col, left = m.cells; left > 0; place++, col = 0) {
        const n = Math.min(left, s.cols - col)
        left -= n
        if (place < top || place >= top + rows) continue
        const el = pool[used] ??= make('div', '', over), p = layout.at(place, col)
        used++
        el.hidden = false
        el.className = m.index === index ? 'bt-match now' : 'bt-match'
        el.style.cssText = `left:${p.x}px;top:${p.y}px;width:${n * w}px;height:${h}px`
      }
    }
    for (let i = used; i < pool.length; i++) pool[i].hidden = true
  }

  const f = {
    get any() { return count > 0 },
    // Goes to the nearest match above the view's end, as the newest output matters most; else to the
    // first below.
    find(next, more = {}) {
      text = next; how = more
      look()
      index = !count ? -1 : Math.max(0, from(layout.topPlace() + layout.whole(), 0) - 1)
      settle()
      if (current) layout.reveal(current.place); else t.schedule()
      return result()
    },
    // 1 goes to the next match below, -1 to the next above; round at the ends.
    step(by) {
      if (count) { index = (index + by + count) % count; settle(); layout.reveal(current.place) }
      return result()
    },
    clear() { f.find('') },
    open() { const picked = core.picked(); bar.open(picked.length < 100 && !picked.includes('\n') ? picked : '') },
    close: () => bar.close(),
    // After output, or a new size.
    changed(atOnce = false) { if (text) later.set(again, atOnce ? 0 : AFTER_OUTPUT) },
    draw(s, range) { drawRuler(s.dropped, layout.end(s)); drawMatches(s, range) },
  }
  const bar = findBar(t, f)
  return f
}
