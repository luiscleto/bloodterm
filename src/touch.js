// Fingers on the text. The browser scrolls; inside a program that scrolls by itself, the finger
// turns its wheel, and the core works out the glide. See docs/touch.svg.
const LONG_PRESS = 420 // ms
const STILL = 10 // pixels a finger may move and still be pressing or tapping
const STOPPING = 120 // ms after moving in which a touch stops the text and nothing else

export function touch(t) {
  const { o, core, layout } = t, { pane } = t.el, press = t.timer()
  // The finger, from down to up: where it went down, whether it `moved`, whether it is `picking`
  // after a long press, whether the program scrolls (`own`), whether it only `stopped` a glide.
  let finger = null, glideCell = { row: 0, col: 0 }

  // How far the finger moves for one turn of the wheel: as far as the text will.
  const turn = () => layout.cell.h * (core.state().wantsMouse ? o.wheelRows : 1)
  const wheel = (turns, cell, keys = 0) => { if (turns && (o.wheelArrows || core.state().wantsMouse)) { core.wheel(turns, keys, cell); t.flush('user') } }
  const glide = () => {
    if (t.closed || !core.gliding()) return
    wheel(core.finger.glide(performance.now(), turn()), glideCell)
    requestAnimationFrame(glide)
  }
  const longPress = () => {
    if (!finger || finger.moved) return
    core.pick.word(layout.spot(finger.x, finger.y))
    finger.picking = t.select.byTouch = true
    finger.shape = layout.shape()
    navigator.vibrate?.(10)
    t.schedule()
  }
  const tap = ({ x, y, cell }) => {
    const s = core.state(), l = s.wantsMouse ? null : t.links.at(layout.spot(x, y))
    if (t.links.asking) t.links.close()
    else if (s.hasPick) t.select.clear()
    else if (l) t.links.ask(l)
    else { t.mouse.click(cell); t.typing.focus() }
  }

  t.listen(pane, 'touchstart', (e) => {
    layout.touching = true
    if (e.touches.length > 1) { press.clear(); finger = null; return }
    const { clientX: x, clientY: y } = e.touches[0], own = !!core.state().scrollsItself
    finger = { x, y, own, moved: false, picking: false, stopped: layout.moving(STOPPING) || core.gliding(), cell: layout.screenCell(x, y) }
    if (own) core.finger.down(y, performance.now())
    if (!finger.stopped) press.set(longPress, LONG_PRESS)
  }, { passive: true })

  t.listen(pane, 'touchmove', (e) => {
    if (!finger) return
    const { clientX: x, clientY: y } = e.touches[0]
    if (!finger.moved && Math.hypot(x - finger.x, y - finger.y) > STILL) {
      finger.moved = true; press.clear()
      // A program wider than the view is moved sideways by the browser.
      if (Math.abs(x - finger.x) > Math.abs(y - finger.y) && pane.scrollWidth > pane.clientWidth + 1) finger.own = false
    }
    if (finger.picking) {
      e.preventDefault()
      // With another size, other text lies under the finger.
      if (finger.moved && finger.shape === layout.shape()) t.select.dragTo(x, y); else t.select.endEdge()
    } else if (finger.own && finger.moved) {
      if (e.cancelable) e.preventDefault()
      wheel(core.finger.moved(y, performance.now(), turn()), finger.cell)
    }
  }, { passive: false })

  t.listen(pane, 'touchend touchcancel', (e) => {
    if (e.touches.length) return
    const f = finger
    finger = null
    layout.touching = false
    press.clear()
    t.select.endEdge()
    if (f?.picking) { if (e.cancelable) e.preventDefault() }
    else if (f && e.type === 'touchend') {
      if (f.own && f.moved) { glideCell = f.cell; if (core.finger.up(performance.now())) requestAnimationFrame(glide) }
      else if (!f.moved && !f.stopped) { e.preventDefault(); tap(f) }
    }
    t.schedule()
  }, { passive: false })

  t.listen(pane, 'contextmenu', (e) => { if (finger || t.select.byTouch || (core.state().wantsMouse && !e.shiftKey)) e.preventDefault() })
  return { get picking() { return !!finger?.picking }, turn, wheel }
}
