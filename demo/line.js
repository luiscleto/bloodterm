// The line one types on: moving in it, history, and completing. It draws itself after the prompt
// and wraps over as many rows as it needs.
const graphemes = new Intl.Segmenter()
const split = (text) => [...graphemes.segment(text)].map((s) => s.segment)
const WIDE = /\p{Emoji_Presentation}|\ufe0f|[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u
// What the terminal sends, cut into pastes, keys and runs of text.
const PARTS = /\x1b\[200~[^]*?\x1b\[201~|\x1b\[[0-9;<]*[A-Za-z~]|\x1bO.|\x1b[^]|[\x00-\x1f\x7f]|[^\x00-\x1f\x7f]+/gu

// `prompt()` gives the prompt and how wide it is. `complete(text)` gives where the last word starts
// and what it can become; `enter(text)` gets a finished line, `leave()` a Ctrl+D on an empty one.
export function lineEditor(term, { prompt, complete, paint, enter, leave }) {
  const history = []
  let chars = [], at = 0, row = 0, wide = 0, cols = 80, seen = null, wanted = ''

  // Where the character before `n` ends, counted from the start of the prompt.
  const spot = (n) => {
    let y = 0, x = wide
    for (const c of chars.slice(0, n)) {
      const w = WIDE.test(c) ? 2 : 1
      if (x + w > cols) { y++; x = 0 }
      x += w
    }
    return x >= cols ? { y: y + 1, x: 0 } : { y, x }
  }
  const text = () => chars.join('')
  // What the history would add. Shown in grey as far as the row goes.
  const guess = () => (chars.length && at === chars.length ? history.findLast((h) => h.startsWith(text()) && h !== text())?.slice(text().length) ?? '' : '')
  const go = ({ y, x }) => `\r${y > row ? `\x1b[${y - row}B` : y < row ? `\x1b[${row - y}A` : ''}${x ? `\x1b[${x}C` : ''}`
  const draw = () => {
    cols = term.size.cols
    let s = `\x1b[?2026h${go({ y: 0, x: wide })}\x1b[J${paint(text())}`
    const end = spot(chars.length), room = cols - end.x - 1, more = split(guess()).slice(0, room)
    // The cursor hangs at the edge of a full row until something follows.
    if (end.x === 0 && end.y) s += '\r\n'
    if (more.length && !more.some((c) => WIDE.test(c))) s += `\x1b[90m${more.join('')}\x1b[0m`
    row = end.y
    const to = spot(at)
    term.write(`${s}${go(to)}\x1b[?2026l`)
    row = to.y
  }
  const set = (next, where = Infinity) => { chars = split(next); at = Math.min(where, chars.length); draw() }
  const insert = (added) => { const before = chars.slice(0, at).join('') + added, after = chars.slice(at).join(''); chars = split(before + after); at = split(before).length; seen = null; draw() }
  const cut = (from, to) => { chars.splice(from, to - from); at = from; seen = null; draw() }
  const wordLeft = () => { let i = at; while (i && chars[i - 1] === ' ') i--; while (i && chars[i - 1] !== ' ') i--; return i }
  const wordRight = () => { let i = at; while (chars[i] === ' ') i++; while (i < chars.length && chars[i] !== ' ') i++; return i }
  const move = (to) => { at = Math.max(0, Math.min(chars.length, to)); draw() }
  // Up and down go through the lines that start with what was typed.
  const recall = (by) => {
    if (seen === null) { wanted = text(); seen = history.length }
    let i = seen + by
    while (i >= 0 && i < history.length && !(history[i].startsWith(wanted) && history[i] !== text())) i += by
    if (i < 0) return
    seen = Math.min(i, history.length)
    set(history[seen] ?? wanted)
  }
  const tab = () => {
    const before = chars.slice(0, at).join(''), { from, options } = complete(before)
    if (!options.length) return term.write('\x07')
    let same = options[0]
    for (const o of options) while (!o.startsWith(same)) same = same.slice(0, -1)
    if (options.length === 1 && !same.endsWith('/')) same += ' '
    if (same.length > before.length - from) { const rest = chars.slice(at).join(''); chars = split(before.slice(0, from) + same + rest); at = split(before.slice(0, from) + same).length; return draw() }
    if (options.length < 2) return
    end()
    term.write(`${options.join('  ')}\r\n`)
    start()
  }
  const end = () => { term.write(`${go(spot(chars.length))}\r\n`); row = 0 }
  const start = () => { const p = prompt(); wide = p.wide; row = 0; term.write(p.text); if (chars.length) draw() }
  const finish = () => {
    const done = text()
    // Without the grey rest.
    at = chars.length
    term.write(`${go(spot(at))}\x1b[J\r\n`)
    row = 0; chars = []; at = 0; seen = null
    if (done.trim() && done !== history.at(-1)) history.push(done)
    enter(done)
  }

  const KEYS = {
    __proto__: null,
    '\r': finish, '\n': finish, '\t': tab,
    '\x7f': () => at && cut(at - 1, at), '\b': () => at && cut(at - 1, at), '\x1b[3~': () => at < chars.length && cut(at, at + 1),
    '\x1b[D': () => move(at - 1), '\x1b[C': () => (at === chars.length && guess() ? insert(guess()) : move(at + 1)), '\x02': () => move(at - 1), '\x06': () => move(at + 1),
    '\x1b[A': () => recall(-1), '\x1b[B': () => recall(1), '\x10': () => recall(-1), '\x0e': () => recall(1), '\x12': () => recall(-1),
    '\x1b[H': () => move(0), '\x01': () => move(0), '\x1b[F': () => move(chars.length), '\x05': () => move(chars.length),
    '\x1b[1;5D': () => move(wordLeft()), '\x1b[1;3D': () => move(wordLeft()), '\x1bb': () => move(wordLeft()), '\x1b[1;5C': () => move(wordRight()), '\x1b[1;3C': () => move(wordRight()), '\x1bf': () => move(wordRight()),
    '\x17': () => cut(wordLeft(), at), '\x1b\x7f': () => cut(wordLeft(), at), '\x15': () => cut(0, at), '\x0b': () => { const keep = at; cut(at, chars.length); at = keep },
    '\x0c': () => { term.write('\x1b[H\x1b[2J\x1b[3J'); start() },
    '\x03': () => { at = chars.length; term.write(`${go(spot(at))}\x1b[J^C\r\n`); row = 0; chars = []; at = 0; seen = null; start() },
    '\x04': () => (chars.length ? at < chars.length && cut(at, at + 1) : leave()),
  }
  return {
    start, history, get text() { return text() },
    // Replaces the line, as a tap on a suggestion does.
    set(next) { seen = null; set(next) },
    // The terminal wrapped the line anew.
    size() { cols = term.size.cols; row = spot(at).y },
    // Takes keys until a line is finished; returns what came after it.
    input(data) {
      const parts = data.match(PARTS) ?? []
      for (const [i, part] of parts.entries()) {
        // Pasted lines are run one by one, so that nothing is lost.
        if (part.startsWith('\x1b[200~')) { const [first, ...rest] = part.slice(6, -6).split(/\r\n?|\n/); insert(first.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')); if (rest.length) { finish(); return rest.join('\r') + parts.slice(i + 1).join('') } continue }
        const key = part.replace(/^\x1bO/, '\x1b[')
        if (KEYS[key]) { KEYS[key](); if (KEYS[key] === finish) return parts.slice(i + 1).join('') } else if (part >= ' ' && part[0] !== '\x1b') insert(part)
      }
      return ''
    },
  }
}
