// Two fingers, or a trackpad, make the text larger or smaller, as in other terminals: lines wrap
// anew and the text stays sharp.
const SMALLEST = 6, LARGEST = 48 // pixels
const STEP = 0.5 // pixels between two sizes
// A trackpad doesn't say when the fingers are lifted, so a pause ends it, in ms.
const PAUSE = 300

export function pinch(t) {
  const { o, layout } = t, { pane } = t.el, ending = t.timer()
  // The size at the start, and how much larger the fingers want it. `apart` is their first distance.
  let from = 0, scale = 1, apart = 0, asked = false, ctrl = false

  const begin = () => { from = o.fontSize; scale = 1; layout.hold() }
  const end = () => {
    if (!from) return
    apply()
    from = apart = 0
    ending.clear()
    layout.release()
  }
  const apply = () => {
    asked = false
    if (!from || t.closed) return
    const size = Math.max(SMALLEST, Math.min(LARGEST, Math.round(from * scale / STEP) * STEP))
    if (size !== o.fontSize) { t.setFontSize(size); o.onFontSize?.(size) }
  }
  // At most once for each of the screen's pictures.
  const to = (s) => { scale = s; if (!asked) { asked = true; requestAnimationFrame(apply) } }
  const between = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)

  t.listen(pane, 'touchstart', (e) => {
    if (e.touches.length !== 2 || !o.pinchText) return end()
    begin()
    apart = Math.max(1, between(e.touches))
  }, { passive: true })
  t.listen(pane, 'touchmove', (e) => {
    if (!apart || e.touches.length < 2) return
    if (e.cancelable) e.preventDefault()
    to(between(e.touches) / apart)
  }, { passive: false })
  t.listen(pane, 'touchend touchcancel', end)

  // Browsers report a trackpad's pinch as a wheel with Ctrl. With the key itself held, the page is
  // zoomed as everywhere.
  t.listen(window, 'keydown keyup', (e) => { ctrl = e.ctrlKey })
  t.listen(window, 'blur', () => { ctrl = false })
  t.listen(pane, 'wheel', (e) => {
    if (!e.ctrlKey || ctrl || !o.pinchText) return
    e.preventDefault()
    if (!from) begin()
    to(scale * Math.exp(-e.deltaY / 100))
    ending.set(end, PAUSE)
  }, { passive: false })
}
