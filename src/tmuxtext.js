// What tmux.js reads from and writes to tmux, as text. All of it comes from outside, so nothing in
// here goes on unless it has the form expected.
const MOST_PANES = 100, MOST_CELLS = 1000, MOST_HISTORY = 5000

// One word for tmux, which reads quotes as a shell does. A # would start one of its formats, and
// those can run programs. Those before a [ it leaves as they are.
export const quote = (text) => `'${text.replace(/[\0-\x1f\x7f]/g, ' ').replace(/#+(?![#[])/g, '$&$&').replaceAll("'", "'\\''")}'`

// Commands that paste `bytes` into a pane, marked as a paste if its program wants that, which only tmux knows
// before 3.7. As `name` it has them for that long.
export function pasted(id, name, bytes, piece) {
  const commands = []
  for (let i = 0; i < bytes.length; i += piece) commands.push(`set-buffer ${i ? '-a ' : ''}-b ${name} -- "${Array.from(bytes.subarray(i, i + piece), (b) => `\\${b.toString(8).padStart(3, '0')}`).join('')}"`)
  return [...commands, `paste-buffer -p -d -b ${name} -t %${id}`]
}

// 'b25d,80x24,0,0{40x24,0,0,1,39x24,41,0,2}': a window's size, then what is in it. Only the panes
// matter here, which end in their number. Null if it makes no sense.
export function layoutOf(text = '') {
  const [cols, rows] = text.match(/^[0-9a-f]{4},(\d{1,4})x(\d{1,4}),0,0/)?.slice(1).map(Number) ?? []
  const panes = [...text.slice(5).matchAll(/(\d{1,4})x(\d{1,4}),(\d{1,4}),(\d{1,4}),(\d{1,9})(?![\dx])/g)].map((m) => {
    const [cols, rows, x, y, id] = m.slice(1).map(Number)
    return { id, x, y, cols, rows }
  })
  const fits = (n) => n > 0 && n <= MOST_CELLS
  const sound = fits(cols) && fits(rows) && panes.length > 0 && panes.length <= MOST_PANES && new Set(panes.map((p) => p.id)).size === panes.length &&
    panes.every((p) => p.cols && p.rows && p.x + p.cols <= cols && p.y + p.rows <= rows) && panes.reduce((n, p) => n + p.cols * p.rows, 0) <= cols * rows
  return sound ? { cols, rows, panes } : null
}

const STATE = ['cursor_x', 'cursor_y', 'cursor_flag', 'insert_flag', 'keypad_cursor_flag', 'keypad_flag', 'wrap_flag', 'mouse_standard_flag', 'mouse_button_flag',
  'mouse_all_flag', 'mouse_utf8_flag', 'mouse_sgr_flag', 'bracket_paste_flag', 'scroll_region_upper', 'scroll_region_lower', 'alternate_on', 'alternate_saved_x',
  'alternate_saved_y', 'history_size', 'pane_in_mode', 'cursor_shape', 'cursor_blinking', 'pane_key_mode', 'pane_width', 'pane_title']

// The commands that fetch a pane, for one line: how it is, a sequence it is in the middle of, its screen,
// the screen behind a program's own, and the rows above. `numbered`: with a number before each row and
// whether it wraps. An older tmux is asked twice, for the rows and for them joined where they wrap.
export function capture(id, numbered, history) {
  const rows = (more) => (numbered ? ['-e -C -L -F -N'] : ['-e -C -N', '-J']).map((how) => `capture-pane -p ${how} -t %${id}${more}`)
  return [`display-message -p -t %${id} '${STATE.map((name) => `#{${name}}`).join()}'`, `capture-pane -p -P -C -t %${id}`, ...rows(''), ...rows(' -a -q'),
    ...(history ? rows(` -S -${Math.min(history, MOST_HISTORY)} -E -1`) : [])]
}

const unescape = (text) => text.replace(/\\(\\|[0-3][0-7]{2})/g, (_, c) => (c === '\\' ? c : String.fromCharCode(parseInt(c, 8))))
// A captured row without its looks. A backslash of its own is there twice.
const plain = (row) => row.replace(/(\\\\)|\\033\[[\d;:]*m|\\033\]8;.*?\\033\\\\|\\01[67]/g, (_, own) => (own ? '\\' : ''))
// A background, as tmux gives it: at the end of a sequence.
const GROUND = /(?:^|;)(4[0-7]|10[0-7]|48[;:].+)$/
// Each captured part starts without looks, link and line drawing.
const FRESH = '\\033[m\\033]8;;\\033\\\\\\017'
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]|(?!\p{RI})\p{Emoji_Presentation}/gu
// How many cells a text takes at least.
const cells = (text) => { const t = text.replace(/\u200d.|[\p{M}\p{Emoji_Modifier}]/gu, ''); return [...t].length + (t.match(WIDE)?.length ?? 0) }

// Captured rows as [row, whether tmux says it wraps]. Where they are `joined`, a line that is longer than its
// row goes on in the next. Spaces don't count, as tmux doesn't give the same ones both times.
function rowsOf([{ text }, joined]) {
  const rows = text.split('\n').slice(0, -1), lines = joined?.text.replaceAll(' ', '').split('\n')
  let rest = '', n = 0
  if (rows.length) rows[0] = joined ? FRESH + rows[0] : rows[0].replace(/^-?\d+ \S+ /, `$&${FRESH}`)
  return rows.map((row) => {
    if (!joined) { const [, flags, own] = row.match(/^-?\d+ (\S+) (.*)$/s) ?? [, '', '']; return [own, flags.includes('W')] }
    const own = plain(row).replaceAll(' ', '')
    rest ||= lines[n++] ?? ''
    rest = rest.startsWith(own) ? rest.slice(own.length) : ''
    return [row, rest !== '']
  })
}

// Rows as output that draws them.
function drawn(rows, cols) {
  let out = '', ground = '', reversed = false
  rows.forEach(([row, wraps], i) => {
    for (const [, looks] of row.matchAll(/\\\\|\\033\[([\d;:]*)m/g)) {
      if (looks === undefined) continue
      const ends = /^(0?|49)(;|$)/.test(looks)
      ground = looks.match(GROUND)?.[1] ?? (ends ? '' : ground)
      reversed = /(^|;)7$/.test(looks) || (reversed && !ends && looks !== '27')
    }
    const last = i === rows.length - 1, next = wraps && !last ? plain(rows[i + 1][0]) : '', first = [...next][0] ?? ' '
    // tmux still says so of a row that was erased since. That one wouldn't go on by itself.
    const goesOn = wraps && !last && cells(plain(row)) + cells(first) > cols
    // tmux fills up rows with spaces, which matter only where they are coloured.
    out += unescape(goesOn || ground || reversed ? row : row.replace(/ +$/, ''))
    // It wraps by the next row's first character, which is then drawn again: that row can be blank. And a new
    // row would be filled with the background.
    if (!last) out += (ground && '\x1b[49m') + (goesOn ? `${first}\r` : '\r\n') + (ground && `\x1b[${ground}m`)
  })
  return out + unescape(FRESH)
}

// What makes a terminal look like the pane that was captured. Null if tmux couldn't tell.
export function redraw(answers, numbered) {
  const each = numbered ? 1 : 2, part = (i) => answers.slice(2 + i * each, 2 + (i + 1) * each), must = 2 + 2 * each
  if (answers.length < must || !answers.slice(0, must).every((a) => a.ok && !a.cut)) return null
  const [state, begun] = answers, screen = rowsOf(part(0)), values = state.text.trimEnd().split(','), s = {}
  STATE.forEach((name, i) => { s[name] = values[i] ?? '' })
  s.pane_title = values.slice(STATE.length - 1).join()
  const n = (name) => Math.min(Number(s[name]) || 0, MOST_CELLS), on = (name) => (s[name] === '1' ? 'h' : 'l'), alt = s.alternate_on === '1'
  const go = (x, y) => `\x1b[${n(y) + 1};${n(x) + 1}H`
  // It can have been drawn before.
  let text = '\x1b[?1049l\x1b[!p\x1b[?7h\x1b[m\x1b[H\x1b[2J\x1b[3J'
  // tmux gives line drawing as SO and SI. Programs in it expect the same of them.
  text += '\x1b)0'
  const above = part(2), had = n('history_size') && above.length && above.every((a) => a.ok && !a.cut) ? rowsOf(above) : []
  text += drawn([...had, ...(alt ? rowsOf(part(1)) : screen)], n('pane_width'))
  if (alt) text += `${go('alternate_saved_x', 'alternate_saved_y')}\x1b[?1049h\x1b[H${drawn(screen, n('pane_width'))}`
  text += `\x1b[4${on('insert_flag')}\x1b[?1${on('keypad_cursor_flag')}\x1b${s.keypad_flag === '1' ? '=' : '>'}\x1b[?1000l\x1b[?1002l\x1b[?1003l`
  for (const [mode, name] of [[1000, 'mouse_standard_flag'], [1002, 'mouse_button_flag'], [1003, 'mouse_all_flag']]) if (s[name] === '1') text += `\x1b[?${mode}h`
  text += `\x1b[?1005${on('mouse_utf8_flag')}\x1b[?1006${on('mouse_sgr_flag')}\x1b[?2004${s.bracket_paste_flag ? on('bracket_paste_flag') : 'h'}\x1b[>4;${s.pane_key_mode.match(/^Ext ([12])$/)?.[1] ?? 0}m`
  const shape = { block: 2, underline: 4, bar: 6 }[s.cursor_shape]
  if (shape) text += `\x1b[${shape - (s.cursor_blinking === '1' ? 1 : 0)} q`
  text += `\x1b[${n('scroll_region_upper') + 1};${n('scroll_region_lower') + 1}r${go('cursor_x', 'cursor_y')}`
  if (s.wrap_flag === '0') text += '\x1b[?7l'
  if (s.cursor_flag === '0') text += '\x1b[?25l'
  return { text: text + unescape(begun.text.replace(/\n$/, '')), title: s.pane_title, asksPastes: !s.bracket_paste_flag, mode: !['', '0'].includes(s.pane_in_mode) }
}
