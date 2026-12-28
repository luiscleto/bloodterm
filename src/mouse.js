// The mouse: for the program if it wants it, unless Shift is held; else for selecting and links.
import { held } from './dom.js'
import { MOUSE, NO_BUTTON } from './core.js'

const LEFT = 0, RIGHT = 2
// Pixels. A wheel's notch is 50 to 120 of them, depending on the browser and the system.
const NOTCH = 40, FULL_NOTCH = 120

export function mouse(t) {
  const { o, core, layout } = t, { pane } = t.el
  // What the pressed button does: either it is the program's ({ button }), or it selects from
  // `spot`, once it has moved (`on`), and may open `link` if it hasn't.
  let down = null, told = { row: -1, col: -1 }, turned = 0, hovered = ''
  const withKey = (e) => e.ctrlKey || e.metaKey

  const pickFrom = (e, spot, s) => {
    const more = e.shiftKey && !!s.hasPick
    t.select.byTouch = false
    if (more) core.pick.to(spot)
    else if (e.detail === 2) core.pick.word(spot)
    else if (e.detail > 2) core.pick.line(spot)
    else core.pick.none()
    return more || e.detail > 1
  }
  t.listen(pane, 'mousedown', (e) => {
    // Not on a scroll bar.
    const r = pane.getBoundingClientRect()
    if (e.clientX - r.left > pane.clientWidth || e.clientY - r.top > pane.clientHeight) return
    t.typing.endMenu()
    t.links.close()
    const s = core.state(), spot = layout.spot(e.clientX, e.clientY)
    const hadPick = !!s.hasPick, forProgram = s.wantsMouse && !e.shiftKey
    const canOpen = e.button === LEFT && e.detail === 1 && !e.shiftKey && (withKey(e) || (!s.wantsMouse && o.linkClick === 'plain'))
    const link = canOpen ? t.links.at(spot) : null
    if (link && s.wantsMouse) { t.links.follow(link, e); e.preventDefault(); return }
    if (forProgram) {
      core.mouse(e.button, MOUSE.press, held(e), layout.screenCell(e.clientX, e.clientY))
      down = { button: e.button }
      t.flush('user')
    } else if (e.button === LEFT) {
      down = { spot, x: e.clientX, y: e.clientY, on: pickFrom(e, spot, s), block: e.altKey, link: hadPick ? null : link }
      t.schedule()
    } else {
      // Middle button (paste) and right button (menu), not extra mouse buttons.
      if (e.button <= RIGHT) t.typing.openMenu(e)
      return
    }
    e.preventDefault()
    t.typing.focus()
  })

  const hover = (e) => {
    const s = core.state(), spot = layout.spot(e.clientX, e.clientY)
    // Looking for a link can take a while, and the mouse reports every few pixels.
    const now = `${spot.place} ${spot.col} ${withKey(e)} ${t.links.version}`
    if (now === hovered) return
    hovered = now
    const looks = (!s.wantsMouse && o.linkClick === 'plain') || withKey(e)
    const link = looks && spot.place < layout.end(s) ? t.links.at(spot) : null
    if (t.links.show(link)) { pane.classList.toggle('linked', !!link); t.schedule() }
  }
  t.listen(window, 'mousemove', (e) => {
    // No movement is heard while the browser's menu is open.
    if (!e.buttons) t.typing.endMenu()
    const over = pane.contains(e.target)
    if (!down && !e.buttons && over && !t.links.asking && !t.select.byTouch) hover(e)
    if (down?.spot) {
      if (!down.on) {
        if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < layout.cell.w / 2) return
        down.on = true
        core.pick.from(down.spot)
        if (down.block) core.pick.block()
      }
      t.select.dragTo(e.clientX, e.clientY)
    } else if ((down || over) && !e.shiftKey && core.state().wantsMouse) {
      const cell = layout.screenCell(e.clientX, e.clientY)
      if (cell.row === told.row && cell.col === told.col) return
      told = cell
      core.mouse(down ? down.button : NO_BUTTON, MOUSE.move, held(e), cell)
      t.flush('user')
    }
  })
  t.listen(pane, 'mouseleave', () => { if (!t.links.asking && t.links.show(null)) t.schedule() })
  t.listen(window, 'mouseup', (e) => {
    t.select.endEdge()
    const was = down
    down = null
    if (!was) return
    if (!was.spot) { core.mouse(was.button, MOUSE.release, held(e), layout.screenCell(e.clientX, e.clientY)); t.flush('user') }
    else if (was.link && !was.on) t.links.follow(was.link, e)
  })

  t.listen(pane, 'wheel', (e) => {
    const s = core.state(), { cell, seen } = layout
    if (!s.scrollsItself || e.shiftKey || e.ctrlKey) return
    e.preventDefault()
    // Some mice count in lines or pages.
    const pixels = -e.deltaY * [1, cell.h, seen.height][e.deltaMode]
    let n
    if (s.wantsMouse && Math.abs(pixels) >= NOTCH) {
      // The program decides how far a notch goes, so it hears of each one once, however large the text is.
      n = Math.sign(pixels) * Math.max(1, Math.round(Math.abs(pixels) / FULL_NOTCH))
      turned = 0
    } else {
      // A trackpad moves in small steps.
      const turn = cell.h * (s.wantsMouse ? 3 : 1)
      turned += pixels
      n = Math.trunc(turned / turn)
      turned -= n * turn
    }
    t.touch.wheel(n, layout.screenCell(e.clientX, e.clientY), held(e))
  }, { passive: false })

  return {
    // A finger's tap, for a program that wants the mouse.
    click(cell) { if (core.mouse(LEFT, MOUSE.press, 0, cell)) { core.mouse(LEFT, MOUSE.release, 0, cell); t.flush('user') } },
  }
}
