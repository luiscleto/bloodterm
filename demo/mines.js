// A minefield to tap on. A cell is four columns by two rows, as large as a fingertip on a phone.
const MINES = 0.14, W = 4, H = 2
const INKS = ['', '110;160;255', '120;210;140', '255;95;105', '200;130;255', '255;170;80', '90;220;220', '240;240;240', '160;160;160']
const back = ([r, g, b]) => `\x1b[48;2;${r};${g};${b}m`

export function mines(term, end) {
  let w, h, left, top, field, open, flags, over, drops, first, flagging = false, x = 0, y = 0, byKeys = false, tick = 0
  const at = (cx, cy) => cy * w + cx
  const around = (i) => {
    const cx = i % w, cy = Math.floor(i / w), all = []
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && cx + dx >= 0 && cx + dx < w && cy + dy >= 0 && cy + dy < h) all.push(at(cx + dx, cy + dy))
    return all
  }
  const count = (i) => around(i).filter((n) => field.has(n)).length
  const start = () => {
    const { cols, rows } = term.size
    w = Math.max(3, Math.min(16, Math.floor((cols - 2) / W))); h = Math.max(3, Math.min(12, Math.floor((rows - 3) / H)))
    left = Math.floor((cols - w * W) / 2); top = 2
    field = new Set(); open = new Set(); flags = new Set(); over = ''; drops = []; first = true
    x = w >> 1; y = h >> 1
    term.write('\x1b[2J'); draw()
  }
  // The first cell and those around it are always safe.
  const lay = (safe) => {
    const free = Array.from({ length: w * h }, (_, i) => i).filter((i) => i !== safe && !around(safe).includes(i))
    for (let n = Math.max(1, Math.round(w * h * MINES)); n && free.length; n--) field.add(free.splice(Math.floor(Math.random() * free.length), 1)[0])
    first = false
  }
  const dig = (i) => {
    if (over || flags.has(i)) return
    if (first) lay(i)
    // On a number: opens the rest around it, once its mines are marked.
    const todo = open.has(i) && around(i).filter((n) => flags.has(n)).length === count(i) ? around(i).filter((n) => !flags.has(n) && !open.has(n)) : [i]
    while (todo.length) {
      const n = todo.pop()
      if (open.has(n)) continue
      open.add(n)
      if (field.has(n)) { over = 'lost'; drops = Array.from({ length: w * W }, (_, c) => ({ c, y: Math.floor(n / w) * H - Math.abs(c - (n % w) * W - 1.5) * 0.9 - Math.random() * 5, v: 0.25 + Math.random() * 0.5 })) } else if (!count(n)) todo.push(...around(n).filter((k) => !flags.has(k)))
    }
    if (!over && open.size === w * h - field.size) over = 'won'
  }
  const flag = (i) => { if (!over && !open.has(i)) { if (!flags.delete(i)) flags.add(i) } }
  const cell = (i) => {
    const cx = i % w, cy = Math.floor(i / w), even = (cx + cy) % 2, here = byKeys && !over && cx === x && cy === y
    const shown = open.has(i) || (over === 'lost' && field.has(i)), n = shown && !field.has(i) ? count(i) : 0
    const ground = shown ? (field.has(i) ? [120, 10, 28] : even ? [22, 18, 19] : [27, 22, 23]) : here ? [150, 40, 55] : even ? [74, 28, 36] : [84, 33, 42]
    if (shown && here) ground.forEach((v, k) => { ground[k] = v + 34 })
    const lines = shown && field.has(i) ? ['\x1b[38;2;255;80;95m ▗▖ ', ' ▜▛ '] : n ? [`\x1b[1;38;2;${INKS[n]}m ${n}  `, '    '] : flags.has(i) ? ['\x1b[38;2;255;214;120m ▐▶ ', ' ▐  '] : ['    ', '    ']
    return lines.map((l, k) => `\x1b[${top + cy * H + k + 1};${left + cx * W + 1}H${back(ground)}${l}`).join('') + '\x1b[0m'
  }
  const draw = () => {
    const say = (row, s) => `\x1b[${row};1H\x1b[K\x1b[${row};${left + 1}H${s}`
    const state = over === 'lost' ? '\x1b[1;31mYou bled out.\x1b[0m Tap for another.' : over ? '\x1b[1;32mNot a drop spilled.\x1b[0m Tap for another.' : `\x1b[1mmines\x1b[0m ${Math.max(0, (first ? Math.round(w * h * MINES) : field.size) - flags.size)} left \x1b[90m${flagging ? '· taps mark' : '· taps dig'}\x1b[0m`
    let s = `\x1b[?2026h${say(1, state)}`
    for (let i = 0; i < w * h; i++) s += cell(i)
    // Blood runs down over the field.
    for (const d of drops) for (let r = 0; r <= Math.min(d.y, h * H - 1); r++) if (r > d.y - 9) s += `\x1b[${top + r + 1};${left + d.c + 1}H\x1b[38;2;${190 - Math.round((d.y - r) * 12)};12;30m█`
    term.write(`${s}\x1b[0m\x1b[?2026l`)
  }
  const act = (i, mark) => { if (over) { if (!drops.length || drops.every((d) => d.y > h * H)) start(); return } if (mark) flag(i); else dig(i); draw() }

  term.write('\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h')
  start()
  return {
    // Keeps the field where it still fits, as after turning the phone back.
    size() { const { cols, rows } = term.size; if (first || w * W > cols || h * H + top > rows) start(); else { left = Math.floor((cols - w * W) / 2); term.write('\x1b[2J'); draw() } },
    stop: () => term.write('\x1b[?1000l\x1b[?1006l'),
    tick() {
      if (!drops.length || (tick++ & 1)) return
      if (drops.every((d) => d.y > h * H + 9)) { drops = []; draw(); return }
      for (const d of drops) d.y += d.v
      draw()
    },
    hints: () => [[flagging ? 'dig' : 'mark', 'f'], ['new field', 'n'], ['quit', 'q']],
    input(data) {
      for (const [, button, col, row, press] of data.matchAll(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g)) {
        const cx = Math.floor((col - 1 - left) / W), cy = Math.floor((row - 1 - top) / H)
        if (press !== 'M' || button > 2) continue
        byKeys = false
        if (over) act(0); else if (cx >= 0 && cx < w && cy >= 0 && cy < h) act(at(cx, cy), flagging || button === '2')
      }
      for (const key of data.replace(/\x1b\[<[\d;]+[Mm]/g, '').match(/\x1b[[O][A-D]|[^]/g) ?? []) {
        if (key === 'q' || key === '\x03') return end()
        if (key === 'n') start()
        if (key === 'f') { flagging = !flagging; draw() }
        const by = { A: [0, -1], B: [0, 1], C: [1, 0], D: [-1, 0] }[key.length > 1 ? key.at(-1) : '']
        if (by) { byKeys = true; x = (x + by[0] + w) % w; y = (y + by[1] + h) % h; draw() }
        if (key === ' ' || key === '\r') { byKeys = true; act(at(x, y), flagging) }
        if (key === 'm') { byKeys = true; act(at(x, y), true) }
      }
    },
  }
}
