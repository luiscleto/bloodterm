// All themes in a list. Moving through it tries them on; a tap does the same.
import { css, themeOf } from '../web/theme.js'

const rgb = (c) => { const h = css(c); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(';') }

export function themePicker(term, host, end) {
  const before = host.theme(), names = host.themes, looks = names.map((n) => themeOf(host.themeNamed(n)))
  let at = Math.max(0, names.indexOf(before)), top = 0
  const draw = () => {
    const { cols, rows } = term.size, seen = rows - 2
    top = Math.max(0, Math.min(top, names.length - seen))
    if (at < top) top = at; else if (at >= top + seen) top = at - seen + 1
    let s = `\x1b[?2026h\x1b[0m\x1b[H\x1b[1mThemes\x1b[0m \x1b[90m${at + 1} of ${names.length}\x1b[0m\x1b[K`
    for (let y = 0; y < seen; y++) {
      const i = top + y, t = looks[i]
      s += `\x1b[${y + 2};1H\x1b[0m`
      if (t) s += `${i === at ? '\x1b[1;31m› \x1b[0;1m' : '  '}${names[i].slice(0, cols - 22).padEnd(Math.min(24, cols - 22))}\x1b[0m\x1b[48;2;${rgb(t.base)}m\x1b[38;2;${rgb(t.ink)}m Aa ${[1, 2, 3, 4, 5, 6].map((k) => `\x1b[38;2;${rgb(t.ansi[k])}m●`).join('')} \x1b[0m`
      s += '\x1b[K'
    }
    term.write(`${s}\x1b[${rows};1H\x1b[7m${' tap or arrows try one on '.slice(0, cols)}\x1b[0m\x1b[K\x1b[?2026l`)
  }
  const pick = (to) => { to = Math.max(0, Math.min(names.length - 1, to)); if (to !== at) { at = to; host.setTheme(names[at]) } draw() }
  term.write('\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h')
  draw()
  return {
    size: draw,
    hints: () => [['keep it', '\r'], ['back to before', 'q'], ['↑', '\x1b[A'], ['↓', '\x1b[B']],
    input(data) {
      for (const [, button, , row, press] of data.matchAll(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g)) {
        if (press !== 'M') continue
        // The wheel moves the list and leaves the choice, as far as it stays in view.
        if (button === '64' || button === '65') { const seen = term.size.rows - 2; top = Math.max(0, Math.min(names.length - seen, top + (button === '64' ? -3 : 3))); pick(Math.max(top, Math.min(top + seen - 1, at))) } else if (button < 3 && row > 1 && row < term.size.rows) pick(Math.min(names.length - 1, top + Number(row) - 2))
      }
      for (const key of data.replace(/\x1b\[<[\d;]+[Mm]/g, '').match(/\x1b[[O][A-D]|[^]/g) ?? []) {
        if (/\x1b.A|^k$/.test(key)) pick(at - 1)
        else if (/\x1b.B|^j$/.test(key)) pick(at + 1)
        else if (key === '\r') return end(0, `${names[at]}, then. "theme" brings you back here.\n`)
        else if (key === 'q' || key === '\x1b') { host.setTheme(before); return end() }
      }
    },
  }
}
