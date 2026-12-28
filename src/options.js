// What a host can choose, with the defaults. `setOptions` can change all but the first group later.
export const FIXED = ['cols', 'rows', 'history', 'painter', 'words', 'wasm']

const WORDS = {
  terminal: 'Terminal', output: 'Output', input: 'Terminal input',
  actions: 'Selection', copy: 'Copy', all: 'Select all', paste: 'Paste', openLink: 'Open link',
  link: 'Link', open: 'Open', latest: 'Latest ↓', sent: 'Copy what the program sent', more: '$n more rows',
  find: 'Find', matchCase: 'Match capitals', wholeWord: 'Whole words', pattern: 'Regular expression', above: 'Previous match', below: 'Next match', close: 'Close', none: 'none', noPattern: 'incomplete', otherPattern: 'not supported', noPatterns: 'not loaded',
}

const DEFAULTS = {
  cols: 80, rows: 24, // until the element's size decides, see `autofit`
  history: 10000, // rows kept above the screen
  painter: 'auto', // 'gpu', 'rows' (page text), or 'auto': WebGPU where there is any
  words: WORDS, // every text a person can see or hear; give only those to change
  wasm: undefined, // the address of bloodterm.wasm, if it isn't beside these files

  autofit: true, // columns and rows follow the element's size
  fontFamily: '"Open Mono", ui-monospace, "Cascadia Mono", "JetBrains Mono", Menlo, "DejaVu Sans Mono", monospace',
  fontSize: 14,
  fontWeight: 400,
  fontWeightBold: 700,
  lineHeight: 1, // times the font's own height
  letterSpacing: 0, // pixels
  paddingX: 12, // pixels beside the text
  paddingY: 8, // pixels above and below it

  theme: undefined, // see theme.js
  joinLetters: true, // words in Arabic, Hindi and the like are drawn whole, right to left where they are
  ligatures: false, // signs that the font joins, such as an arrow for =>, are drawn joined; not with letterSpacing
  minimumContrast: 1, // 4.5 makes any text a program colours readable
  cursorStyle: undefined, // 'block', 'underline' or 'bar', until a program sets it
  cursorBlink: true, // the same; it rests when nobody types for a while
  cursorTrail: true,
  blinkText: true, // text a program lets blink does, and rests with the cursor
  commandMarks: true, // beside prompts, whether the command failed (OSC 133)
  bell: true, // glow when a program rings
  progress: true, // a line at the top (OSC 9;4)

  readOnly: false,
  pinchText: true, // two fingers change the text's size; false zooms the page as elsewhere
  touchKeyboard: true, // a tap opens the phone's keyboard; false for programs that are only tapped
  wheelRows: 3, // that a program which takes the mouse moves for each turn of the wheel; a swipe sends one turn for as many
  wheelArrows: true, // full-screen programs that don't take the mouse get arrow keys from the wheel and from swipes
  linkClick: 'plain', // 'ctrl': only with Ctrl or Command
  schemes: ['http', 'https', 'mailto'], // what a program's own links may lead to. In plain text only these three are found
  pictures: true, // programs may show pictures (Kitty, Sixel, iTerm2)
  programCopies: true, // programs may put text into the clipboard (OSC 52)
  readClipboard: undefined, // (which) => text, or a promise of it: lets programs read the clipboard

  onData: undefined, // (bytes, from): for the program, from the 'user' or the 'terminal' itself
  onSize: undefined, // ({ cols, rows })
  onFontSize: undefined, // (pixels): after fingers changed it
  onFit: undefined, // ({ cols, rows }): what would fit, when `autofit` is off
  onTitle: undefined, // (text)
  onFolder: undefined, // (address): the program's current folder
  onBell: undefined, // ()
  onNotify: undefined, // ({ title, body })
  onProgress: undefined, // ({ state, percent }): 'none', 'normal', 'error', 'unknown' or 'paused'
  onMark: undefined, // ({ kind, code }): 'prompt', 'command', 'output' or 'end'
  onCopy: undefined, // (text): after it went into the clipboard
  onFind: undefined, // ({ count, index })
  onSelection: undefined, // (selected): after the selection changed; false when nothing is selected
  onFollowing: undefined, // (following): whether the view stays at the newest output
  onScroll: undefined, // (row): the first row in view, counted from the oldest kept, after another came there
  onFocus: undefined, // (focused)
  onPainter: undefined, // (name): after the painter changed, also by itself: when the graphics card is ready late, or lost
  onModifiers: undefined, // (bits): what `holdModifiers` holds now
  onKey: undefined, // (event): return false to keep a key from the terminal
  findLinks: undefined, // (line) => [{ from, to, uri }]: links of the host's own in a line of text
  onLink: undefined, // (uri, event): instead of opening it in a new tab
  onLinkHover: undefined, // (uri): the link under the mouse, null when it left
  onTmux: undefined, // for tmux.js only, and not part of the interface: what tmux says in control mode
}

export function checkOptions(given) {
  for (const k of Object.keys(given)) if (!(k in DEFAULTS)) throw new TypeError(`unknown option: ${k}`)
  if (given.wheelRows !== undefined && !(given.wheelRows > 0 && given.wheelRows < Infinity)) throw new TypeError('wheelRows is a number above 0')
}

// An option that is given as undefined is the default.
export const settled = (given) => Object.fromEntries(Object.entries(given).map(([k, v]) => [k, v === undefined ? DEFAULTS[k] : v]))

export function withDefaults(given) {
  checkOptions(given)
  return { ...DEFAULTS, ...settled(given), words: { ...WORDS, ...given.words } }
}
