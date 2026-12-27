// What tmux.js reads from and writes to tmux, as text. All of it comes from outside, so nothing in
// here goes on unless it has the form expected.
const MOST_PANES = 100, MOST_CELLS = 1000, MOST_HISTORY = 5000

// One word for tmux, which reads quotes as a shell does. A # would start one of its formats, and
// those can run programs. Those before a [ it leaves as they are.
export const quote = (text) => `'${text.replace(/[\0-\x1f\x7f]/g, ' ').replace(/#+(?![#[])/g, '$&$&').replaceAll("'", "'\\''")}'`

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
  'alternate_saved_y', 'history_size', 'pane_in_mode', 'cursor_shape', 'cursor_blinking', 'pane_key_mode', 'pane_title']

// The commands that fetch a pane, for one line: how it is, its screen, a sequence it is in the middle
// of, the screen behind a program's own, and the rows above. `numbered`: with a number before each row and
// whether it wraps. Otherwise tmux joins rows that wrap.
export function capture(id, numbered, history) {
  const rows = `capture-pane -p -e -C ${numbered ? '-L -F -N' : '-J'} -t %${id}`
  return [`display-message -p -t %${id} '${STATE.map((name) => `#{${name}}`).join()}'`, rows, `capture-pane -p -P -C -t %${id}`, `${rows} -a -q`,
    ...(history ? [`${rows} -S -${Math.min(history, MOST_HISTORY)} -E -1`] : [])]
}

const unescape = (text) => text.replace(/\\(\\|[0-3][0-7]{2})/g, (_, c) => (c === '\\' ? c : String.fromCharCode(parseInt(c, 8))))
// A background, as tmux gives it: at the end of a sequence.
const GROUND = /(?:^|;)(4[0-7]|10[0-7]|48[;:].+)$/

// Captured rows as output that draws them, and whether the last one goes on in what follows.
function rowsOf(text, numbered) {
  let out = '', wraps = true, ground = '', reversed = false
  for (const line of text.split('\n').slice(0, -1)) {
    let [, flags, row] = numbered ? line.match(/^-?\d+ (\S+) (.*)$/s) ?? [, '', ''] : [, '', line]
    // A new row would be filled with the background.
    if (!wraps) out += ground ? `\x1b[49m\r\n\x1b[${ground}m` : '\r\n'
    wraps = flags.includes('W')
    for (const [, looks] of row.matchAll(/\\033\[([\d;:]*)m/g)) {
      const ends = /^(0?|49)(;|$)/.test(looks)
      ground = looks.match(GROUND)?.[1] ?? (ends ? '' : ground)
      reversed = /(^|;)7$/.test(looks) || (reversed && !ends && looks !== '27')
    }
    // tmux fills up rows with spaces, which matter only where they are coloured.
    out += unescape(wraps || ground || reversed ? row : row.replace(/ +$/, ''))
  }
  return { out: `${out}\x1b[m\x1b]8;;\x1b\\`, wraps }
}

// What makes a terminal look like the pane that was captured. Null if tmux couldn't tell.
export function redraw(answers, numbered) {
  if (answers.length < 4 || !answers.slice(0, 4).every((a) => a.ok && !a.cut)) return null
  const [state, screen, begun, behind, above] = answers, values = state.text.trimEnd().split(','), s = {}
  STATE.forEach((name, i) => { s[name] = values[i] ?? '' })
  s.pane_title = values.slice(STATE.length - 1).join()
  const n = (name) => Math.min(Number(s[name]) || 0, MOST_CELLS), on = (name) => (s[name] === '1' ? 'h' : 'l'), alt = s.alternate_on === '1'
  const go = (x, y) => `\x1b[${n(y) + 1};${n(x) + 1}H`
  // It can have been drawn before.
  let text = '\x1b[?1049l\x1b[!p\x1b[?7h\x1b[m\x1b[H\x1b[2J\x1b[3J'
  if (above?.ok && !above.cut && n('history_size')) { const { out, wraps } = rowsOf(above.text, numbered); text += out + (wraps ? '' : '\r\n') }
  text += rowsOf(alt ? behind.text : screen.text, numbered).out
  if (alt) text += `${go('alternate_saved_x', 'alternate_saved_y')}\x1b[?1049h\x1b[H${rowsOf(screen.text, numbered).out}`
  text += `\x1b[4${on('insert_flag')}\x1b[?1${on('keypad_cursor_flag')}\x1b${s.keypad_flag === '1' ? '=' : '>'}\x1b[?1000l\x1b[?1002l\x1b[?1003l`
  for (const [mode, name] of [[1000, 'mouse_standard_flag'], [1002, 'mouse_button_flag'], [1003, 'mouse_all_flag']]) if (s[name] === '1') text += `\x1b[?${mode}h`
  text += `\x1b[?1005${on('mouse_utf8_flag')}\x1b[?1006${on('mouse_sgr_flag')}\x1b[?2004${on('bracket_paste_flag')}\x1b[>4;${s.pane_key_mode.match(/^Ext ([12])$/)?.[1] ?? 0}m`
  const shape = { block: 2, underline: 4, bar: 6 }[s.cursor_shape]
  if (shape) text += `\x1b[${shape - (s.cursor_blinking === '1' ? 1 : 0)} q`
  text += `\x1b[${n('scroll_region_upper') + 1};${n('scroll_region_lower') + 1}r${go('cursor_x', 'cursor_y')}`
  if (s.wrap_flag === '0') text += '\x1b[?7l'
  if (s.cursor_flag === '0') text += '\x1b[?25l'
  return { text: text + unescape(begun.text.replace(/\n$/, '')), title: s.pane_title, mode: !['', '0'].includes(s.pane_in_mode) }
}
