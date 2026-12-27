// Where everything is: the size of a cell, what fits, and which rows are in view.
//
// A row's `place` counts from the first row there ever was, so it stays the same while output
// arrives and old rows go. `base` is the place at the top of the content that the browser scrolls.

// A finger or a glide counts as moving for this long after the last scroll event, in ms.
const MOVING = 160

// As in CSS.
export const fontOf = (o, scale, bold, italic) => `${italic ? 'italic ' : ''}${bold ? o.fontWeightBold : o.fontWeight} ${o.fontSize * scale}px ${o.fontFamily}`

// How large a cell is, in the font as it is there now. A cell's size is in pixels (w, h) and in dots of
// the screen (dw, dh), of which it is a whole number, so that text is sharp. Also in dots: baseline,
// thickness of lines, and the radius of a selection's corners. `g` and `w` are what measured it, and
// how wide the font itself is.
export function measured(o) {
  const g = new OffscreenCanvas(1, 1).getContext('2d'), dpr = devicePixelRatio
  g.font = fontOf(o, 1)
  const w = g.measureText('0'.repeat(20)).width / 20, box = g.measureText('0')
  const up = Math.round(box.fontBoundingBoxAscent * dpr), own = up + Math.round(box.fontBoundingBoxDescent * dpr)
  const dw = Math.max(1, Math.round(w * dpr) + Math.round(o.letterSpacing * dpr)), dh = Math.max(1, Math.round(own * o.lineHeight))
  return { g, w, cell: { dpr, dw, dh, w: dw / dpr, h: dh / dpr, baseline: up + ((dh - own) >> 1), line: Math.max(1, Math.round(o.fontSize * dpr / 14)), round: Math.round(dh * 0.22) } }
}

export function layout(t) {
  const { o, core } = t, { frame, pane, content } = t.el
  const settling = t.timer()
  let lastTop = 0, lastLeft = 0

  const l = {
    // See `measured`.
    cell: { dpr: 1, dw: 1, dh: 1, w: 1, h: 1, baseline: 1, line: 1, round: 0 },
    seen: { width: 0, height: 0 },
    fits: { cols: o.cols, rows: o.rows },
    base: 0,
    // Whether the view stays at the newest output.
    follow: true,
    // A finger is on the text.
    touching: false,

    font: (scale, bold, italic) => fontOf(o, scale, bold, italic),

    measure() {
      // How far the view is from the top, in rows: other sizes keep that.
      const rows = pane.scrollTop / l.cell.h, had = l.cell.h
      const { g, w, cell } = measured(o)
      l.cell = cell
      core.cellSize(cell.dw, cell.dh)
      if (!l.follow && l.cell.h !== had) { fill(core.state()); setTop(rows * l.cell.h) }
      const even = (text) => [...text].every((c) => Math.abs(g.measureText(c).width - w) < 0.01)
      core.evenGroups((even('éßłŐ') ? 1 : 0) | (even('─│┼╔╬') ? 2 : 0) | (even('█▄▌░') ? 4 : 0))
      frame.style.font = l.font(1)
      frame.style.letterSpacing = `${l.cell.w - w}px`
      for (const [k, v] of Object.entries({ h: `${l.cell.h}px`, 'pad-x': `${o.paddingX}px`, 'pad-y': `${o.paddingY}px`, bold: o.fontWeightBold })) frame.style.setProperty(`--bt-${k}`, v)
    },
    measurePane() {
      l.seen = { width: pane.clientWidth, height: pane.clientHeight }
      // Without a bar to scroll sideways: there is none when the columns fit.
      l.fits = { cols: Math.max(2, Math.floor((l.seen.width - 2 * o.paddingX) / l.cell.w)), rows: Math.max(1, Math.floor(pane.offsetHeight / l.cell.h)) }
      t.painter?.resized({ ...l.seen, count: l.range().count })
    },

    // The place after the last row.
    end: (s) => s.dropped + s.kept,
    // The rows that touch the view when it is scrolled to `y`: the first, how far its top is above
    // the view, and how many. 1e-6 guards against rounding error when cell.h is fractional.
    range(y = pane.scrollTop) {
      const row = Math.floor(y / l.cell.h + 1e-6)
      return { top: l.base + row, offset: y - row * l.cell.h, count: Math.ceil(l.seen.height / l.cell.h) + 1 }
    },
    // Another text whenever a row or a column can lie elsewhere without anything having scrolled.
    shape() { const { cols, rows } = core.state(); return [cols, rows, l.cell.w, l.cell.h, pane.clientWidth, pane.clientHeight].join() },
    // The first row that is whole, and how many whole ones fit.
    topPlace: () => l.base + Math.ceil(pane.scrollTop / l.cell.h - 1e-6),
    whole: () => Math.max(1, Math.floor(l.seen.height / l.cell.h)),
    // The corner of a cell, in the content.
    at: (place, col) => ({ x: o.paddingX + col * l.cell.w, y: (place - l.base) * l.cell.h }),
    // The cell under a point of the page.
    spot(x, y) {
      const r = pane.getBoundingClientRect(), col = Math.floor((x - r.left + pane.scrollLeft - o.paddingX) / l.cell.w)
      return { place: Math.max(0, l.base + Math.floor((pane.scrollTop + y - r.top) / l.cell.h)), col: Math.max(0, Math.min(core.state().cols - 1, col)) }
    },
    // The same, in rows of the program's screen.
    screenCell(x, y) {
      const p = l.spot(x, y), s = core.state()
      return { row: Math.max(0, Math.min(s.rows - 1, p.place - (l.end(s) - s.rows))), col: p.col }
    },

    moving: (ms = MOVING) => performance.now() - movedAt < ms,
    // Brings the content's size up to date, and the view to its end if it follows. Old rows that are
    // gone leave a gap above, which closes when nothing moves: setting the position would stop a glide.
    place(s) {
      // Another device can have set more columns than fit here. Then the text also moves sideways.
      const wide = s.cols * l.cell.w + 2 * o.paddingX, width = wide > l.seen.width + 0.5 ? `${wide}px` : ''
      if (content.style.width !== width) content.style.width = width
      // `dropped` falls below `base` on reset or when entering the alternate screen; otherwise only
      // close the gap above when nothing is scrolling.
      if (s.dropped < l.base || (s.dropped > l.base && (l.follow || (!l.touching && !l.moving())))) {
        const by = (s.dropped - l.base) * l.cell.h, was = pane.scrollTop
        l.base = s.dropped
        if (!l.follow) { fill(s); setTop(Math.max(0, was - by)) }
      }
      // Where less is left than before, the browser moves the view by itself: that is no finger either.
      const still = l.touching && pane.scrollTop === lastTop
      fill(s)
      // A finger may be about to scroll, but not while two of them change the size.
      const ends = l.follow && (!l.touching || held)
      if (ends) { const y = pane.scrollHeight - l.seen.height; if (Math.abs(pane.scrollTop - y) > 0.5) pane.scrollTop = y }
      if (still || ends) lastTop = pane.scrollTop
    },

    // ---- Moving
    goTo(place) {
      l.follow = false
      setTop(Math.max(0, (place - l.base) * l.cell.h))
      if (pane.scrollTop >= pane.scrollHeight - l.seen.height - 2) l.follow = true
      t.schedule()
    },
    // Moves only if the row isn't well in view, and then to the middle.
    reveal(place) {
      l.place(core.state())
      const y = (place - l.base) * l.cell.h, { h } = l.cell
      if (y < pane.scrollTop + h || y > pane.scrollTop + l.seen.height - 2 * h) l.goTo(place - (l.whole() >> 1)); else t.schedule()
    },
    toLatest() { l.follow = true; t.schedule() },

    resize(cols, rows) {
      const s = core.state()
      if (cols === s.cols && rows === s.rows) return
      const now = core.resize(cols, rows, l.range().top), next = core.state()
      l.base = next.dropped
      if (!l.follow) { fill(next); setTop((now - l.base) * l.cell.h) }
      t.links.close()
      t.finder.moved()
      t.flush()
      if (held) held.size = true; else o.onSize?.({ cols, rows })
    },
    // In between, the host and with it the program hear of no new sizes, only of the last one.
    hold() { held ??= {} },
    release() {
      const was = held
      held = null
      if (was?.size) { const { cols, rows } = core.state(); o.onSize?.({ cols, rows }) }
      if (was?.fit) o.onFit?.(l.fits)
    },
    refit() {
      l.measurePane()
      // Hidden: nothing fits, and that is no size to tell anyone.
      if (!l.seen.height) return
      if (o.autofit) l.resize(l.fits.cols, l.fits.rows); else if (held) held.fit = true; else o.onFit?.(l.fits)
      t.schedule()
    },
  }
  let movedAt = -Infinity, held = null
  const setTop = (y) => { pane.scrollTop = y; lastTop = pane.scrollTop }
  const fill = (s) => { const height = `${(l.end(s) - l.base) * l.cell.h}px`; if (content.style.height !== height) content.style.height = height }

  t.listen(pane, 'scroll', () => {
    const y = pane.scrollTop, x = pane.scrollLeft
    // Our own doing, and drawn already.
    if (y === lastTop && x === lastLeft) return
    lastLeft = x
    if (y !== lastTop) {
      movedAt = performance.now()
      if (y >= pane.scrollHeight - l.seen.height - 2) l.follow = true
      else if (y < lastTop) l.follow = false
      lastTop = y
    }
    t.draw()
    // For the gap above, see `place`.
    settling.set(t.schedule, MOVING + 40)
  }, { passive: true })
  return l
}
