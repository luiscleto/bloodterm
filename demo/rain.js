// Blood runs down the screen. A tap splashes.
const GLYPHS = 'ﾊﾋｼﾂｳﾅﾓﾆｻﾜｵﾘ:.=*+<>|╌0123456789BLOD'
// Colours of a trail, by how many rows it is behind its drop.
const TRAIL = [[0, '1;38;2;255;214;214'], [1, '0;38;2;255;74;88'], [4, '0;38;2;200;24;50'], [9, '0;38;2;118;12;34'], [14, '0;38;2;58;8;20']], LENGTH = 19
const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]

export function rain(term, end) {
  let drops = []
  const start = () => { term.write('\x1b[0m\x1b[2J'); const { cols, rows } = term.size; drops = Array.from({ length: Math.ceil(cols * 0.7) }, () => fresh(cols, -Math.random() * rows * 1.5)) }
  const fresh = (cols, y) => ({ x: Math.floor(Math.random() * cols), y, v: 0.25 + Math.random() * 0.75, at: null })
  term.write('\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h')
  start()
  return {
    size: start,
    hints: () => [['quit', 'q']],
    tick() {
      const { cols, rows } = term.size
      let s = '\x1b[?2026h'
      for (const d of drops) {
        d.y += d.v
        const y = Math.floor(d.y)
        // A drop can pass more than one row at a time.
        for (let now = d.at === null ? y : d.at + 1; now <= y; now++) {
          for (const [behind, look] of TRAIL) if (now - behind >= 0 && now - behind < rows) s += `\x1b[${now - behind + 1};${d.x + 1}H\x1b[${look}m${glyph()}`
          if (now - LENGTH >= 0 && now - LENGTH < rows) s += `\x1b[${now - LENGTH + 1};${d.x + 1}H\x1b[0m `
          d.at = now
        }
      }
      drops = drops.flatMap((d) => (d.y - LENGTH < rows ? [d] : d.once ? [] : [fresh(cols, -Math.random() * 12)]))
      term.write(`${s}\x1b[0m\x1b[?2026l`)
    },
    input(data) {
      const { cols } = term.size
      for (const [, button, x, y, press] of data.matchAll(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g)) {
        if (press !== 'M' || button > 2 || drops.length > 600) continue
        for (let i = -4; i <= 4; i++) { const at = x - 1 + i; if (at >= 0 && at < cols) drops.push({ x: at, y: y - 1 + Math.abs(i) * 0.7 - 2, v: 0.5 + Math.random() * 0.8, at: null, once: true }) }
      }
      if (/q|\r| /.test(data.replace(/\x1b\[<[\d;]+[Mm]/g, ''))) end()
    },
  }
}
