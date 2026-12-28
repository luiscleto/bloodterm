// Selecting: the handles for fingers, the bar with Copy, and text that moves on at the edges.
import { make } from './dom.js'

// A drop, 22 by 30, its tip at the top in the middle.
const DROP = 'path("M10 1.2a1.2 1.2 0 0 1 2 0L19.6 14A10 10 0 1 1 2.4 14Z")'
// Closer than this to an edge, the text moves on: every so many ms, by at most so many pixels.
const EDGE = 28, EDGE_EVERY = 30, EDGE_MOST = 30
// The bar's height with its margin, and what the drops need below the selection.
const BAR = 52, DROPS = 34

export function select(t) {
  const { o, core, layout } = t, { over, stage, pane, foot } = t.el
  const hands = ['first', 'last'].map((end) => ({ end, el: make('div', `bt-handle ${end}`, over, { 'aria-hidden': 'true' }) }))
  for (const { el } of hands) make('i', '', el).style.clipPath = DROP
  const bar = make('div', 'bt-panel bt-bar', stage, { role: 'toolbar', 'aria-label': o.words.actions })
  bar.hidden = true
  // `dragging` is the end that a handle holds, and how far the finger is from its cell.
  let byTouch = false, dragging = null, edgeTimer = 0

  const p = {
    // Selections made by touch have handles and the bar.
    get byTouch() { return byTouch }, set byTouch(on) { byTouch = on },
    clear() { if (core.state().hasPick) { core.pick.none(); t.schedule() } byTouch = false },
    all() { core.pick.all(); byTouch = false; t.schedule() },
    copy: () => p.copyText(core.picked()),
    async copyText(text) {
      if (!text) return false
      try { await navigator.clipboard.writeText(text) } catch { if (!t.typing.copyByHand(text)) return false }
      o.onCopy?.(text)
      return true
    },
    // Selects up to a point of the page, and goes on when that is near an edge.
    dragTo(x, y) {
      const go = () => { core.pick.to(layout.spot(x, y)); t.schedule() }
      go()
      p.nearEdge(y, go)
    },
    nearEdge(y, go) {
      const r = pane.getBoundingClientRect()
      let by = 0
      if (y < r.top + EDGE) by = y - r.top - EDGE
      else if (y > r.bottom - EDGE) by = y - r.bottom + EDGE
      p.endEdge()
      if (!by) return
      edgeTimer = setInterval(() => {
        if (t.closed) return p.endEdge()
        pane.scrollTop += Math.max(-EDGE_MOST, Math.min(EDGE_MOST, by / 2))
        go()
      }, EDGE_EVERY)
    },
    endEdge() { clearInterval(edgeTimer) },
    draw(s, x, y) {
      const shown = !!s.hasPick && byTouch
      for (const { end, el } of hands) {
        el.hidden = !shown
        if (!shown) continue
        const c = end === 'first' ? layout.at(s.fromPlace + 1, s.fromCol) : layout.at(s.toPlace + 1, s.toCol + 1)
        el.style.left = `${c.x}px`; el.style.top = `${c.y}px`
      }
      bar.hidden = !shown || !!dragging || t.touch.picking
      if (!bar.hidden) placeBar(s, x, y)
    },
  }
  // Above the selection, or below it, or in the middle if there is no room for either.
  const placeBar = (s, x, y) => {
    openLink.hidden = !t.links.at({ place: s.fromPlace, col: s.fromCol })
    const { width, height } = layout.seen
    const above = layout.at(s.fromPlace, 0).y - y - BAR
    const below = layout.at(s.toPlace + 1, 0).y - y + DROPS
    const midCol = s.fromPlace === s.toPlace ? (s.fromCol + s.toCol) / 2 : s.cols / 2
    const middle = layout.at(0, midCol).x - x, w = bar.offsetWidth
    // Not on what is at the bottom.
    const tops = [...foot.children].filter((el) => !el.hidden).map((el) => el.offsetTop + foot.offsetTop - stage.offsetTop)
    const most = Math.min(height, ...tops) - BAR
    let top = Math.max(4, Math.min(most, (height - 44) / 2))
    if (above > 4) top = Math.max(4, Math.min(most, above))
    else if (below < most) top = below
    bar.style.top = `${top}px`
    bar.style.left = `${Math.max(4, Math.min(width - w - 4, middle - w / 2))}px`
  }
  t.button(bar, o.words.copy, async () => { if (await p.copy()) p.clear() })
  t.button(bar, o.words.all, () => { core.pick.all(); t.schedule() })
  if (navigator.clipboard?.readText) t.button(bar, o.words.paste, async () => { const text = await navigator.clipboard.readText().catch(() => ''); p.clear(); t.typing.paste(text) })
  const openLink = t.button(bar, o.words.openLink, (e) => { const s = core.state(), l = t.links.at({ place: s.fromPlace, col: s.fromCol }); p.clear(); if (l) t.links.follow(l, e) })

  for (const { end, el } of hands) {
    // A page may have swipes of its own. This tells it that the finger is taken.
    t.listen(el, 'touchstart touchmove', (e) => { if (e.cancelable) e.preventDefault() }, { passive: false })
    t.listen(el, 'pointerdown', (e) => {
      const s = core.state(), r = pane.getBoundingClientRect(), { h } = layout.cell
      const c = end === 'first' ? layout.at(s.fromPlace, s.fromCol + 0.5) : layout.at(s.toPlace, s.toCol + 0.5)
      dragging = { end, dx: c.x - pane.scrollLeft + r.left - e.clientX, dy: c.y + h / 2 - pane.scrollTop + r.top - e.clientY, shape: layout.shape() }
      el.setPointerCapture(e.pointerId)
      e.preventDefault(); t.schedule()
    })
    t.listen(el, 'pointermove', (e) => {
      if (!dragging) return
      // With another size, other text lies under the finger.
      if (dragging.shape !== layout.shape()) { dragging = null; p.endEdge(); t.schedule(); return }
      const x = e.clientX + dragging.dx, y = e.clientY + dragging.dy
      const go = () => { if (dragging) { dragging.end = core.pick.end(dragging.end, layout.spot(x, y)); t.schedule() } }
      go()
      p.nearEdge(y, go)
    })
    t.listen(el, 'pointerup pointercancel', () => { dragging = null; p.endEdge(); t.schedule() })
  }
  return p
}
