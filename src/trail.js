// The cursor's trail. The cursor itself is always at its new place at once; what follows is only a
// shape that closes up behind it, so nothing about typing waits for it.

// How fast the corners arrive, in ms: those in front, and those behind.
const FRONT = 18, BACK = 62
// Moves shorter than this many cells, as typing makes them, leave none.
const SHORT = 2.5

export function trail({ make, stage }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), el = make('div', 'bt-trail', stage, { 'aria-hidden': 'true' })
  el.hidden = true
  // `to` is where the cursor is, `at` the shape's corners while it moves.
  let to = null, at = null, slow = [], last = 0
  const corners = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
  const end = () => { at = null; el.hidden = true }
  const step = (now) => {
    if (!at) return
    const dt = Math.min(40, Math.max(1, now - last)), goal = corners(to)
    last = now
    let left = 0
    at.forEach((p, i) => {
      const k = 1 - Math.exp(-dt / slow[i])
      for (const a of [0, 1]) { p[a] += (goal[i][a] - p[a]) * k; left = Math.max(left, Math.abs(goal[i][a] - p[a])) }
    })
    if (left < 1) return end()
    const xs = at.map((p) => p[0]), ys = at.map((p) => p[1])
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y
    const poly = at.map((p) => `${p[0] - x}px ${p[1] - y}px`).join()
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;clip-path:polygon(${poly})`
    el.hidden = false
    requestAnimationFrame(step)
  }
  return {
    stop() { end(); to = null },
    // The cursor is now here, in the view. `jumped` says that it moved in the text, not only with it.
    move(next, jumped) {
      const was = to
      to = next
      if (!was || !jumped || calm.matches) { if (!jumped || calm.matches) end(); return }
      const dx = next.x - was.x, dy = next.y - was.y
      if (Math.abs(dy) < 1 && Math.abs(dx) < next.w * SHORT) return
      const x0 = next.x + next.w / 2, y0 = next.y + next.h / 2, resting = !at
      at ??= corners(was)
      // Corners ahead in the direction of travel arrive sooner; those behind stretch out.
      slow = corners(next).map(([x, y]) => ((x - x0) * dx * 2 + (y - y0) * dy > 0 ? FRONT : BACK))
      if (resting) { last = performance.now(); requestAnimationFrame(step) }
    },
  }
}
