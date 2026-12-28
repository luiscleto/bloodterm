/** A colour as a 24-bit number (`0xdc1f3a`) or CSS hex string (`'#dc1f3a'`). */
export type Color = number | string

/**
 * Terminal colour palette. Omitted fields fall back to the default Blood theme (`BLOOD` in `theme.js`),
 * except `cursorText` (falls back to `base`) and `accent` (falls back to `link`, `cursor` or Blood's accent).
 */
export interface Theme {
  /** Display name of the theme. */
  name?: string
  /** Whether the theme is designed for dark surroundings (affects UI controls). */
  isDark?: boolean
  /** Default text colour. */
  ink?: Color
  /** Default background colour. */
  base?: Color
  /** Cursor colour. */
  cursor?: Color
  /** Text colour drawn inside a block cursor. */
  cursorText?: Color
  /** Selection highlight colour, blended over text using `pickStrength`. */
  pick?: Color
  /** Opacity of the selection highlight, from 0 to 1. */
  pickStrength?: number
  /** Highlight colour for search matches. */
  match?: Color
  /** Underline colour for hovered or tapped links. */
  link?: Color
  /** Colour for terminal controls: selection handles, bars and progress indicator. */
  accent?: Color
  /** The 16 ANSI colours (0–15) used by programs. */
  ansi?: Color[]
  /** Optional CSS `background-image` shown behind the terminal text. */
  backdrop?: string
}

/** A dark and light theme pair that follows the system colour scheme automatically. */
export interface ThemePair { dark: Theme, light: Theme }

/** A `Uint8Array` that sockets and requests accept as it is, in every TypeScript version. */
export type Bytes = ReturnType<typeof Uint8Array.from>

/** Grid size in columns and rows. */
export interface Size { cols: number, rows: number }

/**
 * Search result: total match count and 0-based active match index (`-1` if none).
 * - `searching`: `true` while a search over a long history is still running, or while `pattern.wasm` loads for the first regular expression. Matches near the view appear first; `onFind` fires again as results arrive and when finished.
 * - `wrong`: `true` when no search could run; `why` explains the cause: `'incomplete'` (invalid syntax), `'unsupported'` (uses lookahead, lookbehind or back references), or `'failed'` (`pattern.wasm` failed to load or threw; the next `find()` retries).
 */
export interface Found { count: number, index: number, searching?: boolean, wrong?: boolean, why?: 'incomplete' | 'unsupported' | 'failed' }

/**
 * Options for `find()`. All default to `false`.
 *
 * When `pattern` is `true`, `text` is matched line by line in linear time using `pattern.wasm`.
 * Differences from JavaScript regular expressions:
 * - Lookahead, lookbehind and back references (`(?=x)`, `(?<=x)`, `\1`) are not supported.
 * - The longest alternative wins rather than the first (`a|ab` matches all of `ab`).
 * - Inside `[...]`, escape a literal bracket as `\[`; `&&` and `--` combine character classes.
 * - `\w`, `\d` and `\b` match letters and digits across all alphabets.
 */
export interface FindOptions {
  /** Match letter case. Default `false` (case-insensitive across all alphabets). */
  matchCase?: boolean
  /** Match whole words only. Default `false`. */
  wholeWord?: boolean
  /** Treat `text` as a regular expression. Default `false`. */
  pattern?: boolean
}

/** A cell position: 0-based `row` counted from the oldest kept row, and 0-based `col`. */
export interface Cell {
  /** 0-based row counted from the oldest kept row. */
  row: number
  /** 0-based column. */
  col: number
}

/** Snapshot of view, cursor and selection positions from `Terminal.state`. Row numbers shift once old scrollback rows are dropped. */
export interface State {
  /** Total kept rows, including both scrollback and the visible screen. */
  rows: number
  /** 0-based index of the first row currently in view. */
  top: number
  /** Cursor cell position. */
  cursor: Cell
  /** Whether a full-screen program is using the alternate screen (only its rows are counted). */
  fullScreen: boolean
  /** Whether the program takes the mouse: clicks, swipes and the wheel then go to it. */
  wantsMouse: boolean
  /** First and last selected cells (both inclusive), or `null` if nothing is selected. */
  selected: { from: Cell, to: Cell } | null
}

/** One kept row read via `Terminal.row()`, trimmed after the last written cell. */
export interface Row {
  /** Text written in this row. */
  text: string
  /** Column index of each UTF-16 code unit in `text`, plus one final entry for the column after the last written cell. */
  columns: number[]
  /** Whether this row continues from the row above. */
  wrapped: boolean
}

/** A custom link returned by `findLinks`: UTF-16 character range (`to` exclusive) within the line and its target URI. */
export interface HostLink { from: number, to: number, uri: string }

/** Active rendering backend: WebGPU canvas (`'gpu'`) or DOM page text (`'rows'`). */
export type Painter = 'gpu' | 'rows'

/**
 * Options that can be updated while the terminal is open via `setOptions()`.
 * Passing `undefined` for an option restores its default (see `src/options.js`).
 */
export interface ChangingOptions {
  /** Resize columns and rows automatically to fit the container element. Default `true`. */
  autofit?: boolean
  /** CSS `font-family` list for terminal text. */
  fontFamily?: string
  /** Font size in pixels. Default `14`. */
  fontSize?: number
  /** Allow two-finger pinch to resize terminal text; `false` leaves pinching to the page. Default `true`. */
  pinchText?: boolean
  /** Font weight for regular text. Default `400`. */
  fontWeight?: number
  /** Font weight for bold text. Default `700`. */
  fontWeightBold?: number
  /** Row height as a multiple of the font's height. Default `1`. */
  lineHeight?: number
  /** Extra horizontal spacing per cell, in pixels. Non-zero values disable `ligatures`. Default `0`. */
  letterSpacing?: number
  /** Horizontal padding beside the text, in pixels. Default `12`. */
  paddingX?: number
  /** Vertical padding above and below the text, in pixels. Default `8`. */
  paddingY?: number

  /** Draw words in Arabic, Hindi and other joining scripts whole, right to left where appropriate. Default `true`. */
  joinLetters?: boolean
  /** Join programming ligatures (such as `=>`) when supported by the font. Disabled under the cursor and when `letterSpacing` is non-zero. Default `false`. */
  ligatures?: boolean
  /** Theme or dark/light pair. Defaults to Blood. */
  theme?: Theme | ThemePair
  /** Minimum contrast ratio (1 to 21) for program-coloured text. `4.5` keeps all text legible. Default `1`. */
  minimumContrast?: number
  /** Default cursor shape until a program changes it; restored after terminal or cursor resets. Default `'block'`. */
  cursorStyle?: 'block' | 'underline' | 'bar'
  /** Whether the cursor blinks until a program changes it; pauses when idle. Default `true`. */
  cursorBlink?: boolean
  /** Draw a brief trail when a block cursor jumps across cells. Default `true`. */
  cursorTrail?: boolean
  /** Animate blinking text in step with the cursor; pauses when idle and respects reduced-motion settings. Default `true`. */
  blinkText?: boolean
  /** Show pass/fail marks beside shell prompts (OSC 133). Default `true`. */
  commandMarks?: boolean
  /** Flash an edge glow when a program rings the bell. Default `true`. */
  bell?: boolean
  /** Show a progress bar along the top edge when reported by a program (OSC 9;4). Default `true`. */
  progress?: boolean

  /** Ignore keyboard input, typing and pastes. Default `false`. */
  readOnly?: boolean
  /** Open the on-screen keyboard on tap on touch devices. Set `false` for tap-only programs. Default `true`. */
  touchKeyboard?: boolean
  /** Rows that a program which takes the mouse moves for each wheel report. A swipe sends one report for that many rows, so use `1` for programs that move one row. A mouse wheel always sends one per notch. Default `3`. */
  wheelRows?: number
  /** Send arrow keys for the wheel and swipes to full-screen programs that don't take the mouse, such as `less`. Default `true`. */
  wheelArrows?: boolean
  /** Open links on a plain click (`'plain'`) or only with Ctrl/Command (`'ctrl'`). Default `'plain'`. */
  linkClick?: 'plain' | 'ctrl'
  /** Allowed URI schemes for program-created links (OSC 8); plain-text detection matches only `http`, `https` and `mailto`. Default `['http', 'https', 'mailto']`. */
  schemes?: string[]
  /** Allow programs to display Kitty, Sixel and iTerm2 pictures (up to 64 MB unpacked). Turning this off clears existing pictures. Default `true`. */
  pictures?: boolean
  /** Allow programs to write text to the clipboard (OSC 52). Default `true`. */
  programCopies?: boolean
  /** Called when a program requests clipboard contents (OSC 52). Omitted by default so programs cannot read the clipboard. */
  readClipboard?: (which: string) => string | Promise<string>

  /**
   * Called with bytes to send to the program.
   * `from` is `'user'` for typing, keys, pastes and mouse events, or `'terminal'` for replies to program queries and focus reports.
   */
  onData?: (bytes: Bytes, from: 'user' | 'terminal') => void
  /** Called when the terminal grid dimensions change. */
  onSize?: (size: Size) => void
  /** Called with the new font size in pixels after a pinch gesture. */
  onFontSize?: (px: number) => void
  /** Called with the grid size that fits the element when `autofit` is `false`. */
  onFit?: (size: Size) => void
  /** Called when a program sets the window title. */
  onTitle?: (title: string) => void
  /** Called when a program reports its working directory (usually a `file:` URI). */
  onFolder?: (address: string) => void
  /** Called when a program rings the bell. */
  onBell?: () => void
  /** Called when a program sends a desktop notification (OSC 9, 99 or 777). */
  onNotify?: (note: { title: string, body: string }) => void
  /** Called when a program reports progress (OSC 9;4). */
  onProgress?: (progress: { state: 'none' | 'normal' | 'error' | 'unknown' | 'paused', percent: number | null }) => void
  /** Called on shell prompt marks (OSC 133). */
  onMark?: (mark: { kind: 'prompt' | 'command' | 'output' | 'end', code: number | null }) => void
  /** Called after text is copied to the clipboard. */
  onCopy?: (text: string) => void
  /** Called when search results or the active match change, and periodically during a long search. */
  onFind?: (found: Found) => void
  /** Called when the selection changes; `false` when cleared. */
  onSelection?: (selected: boolean) => void
  /** Called when the view starts or stops staying pinned to the latest output. */
  onFollowing?: (following: boolean) => void
  /** Called when the top visible row changes (by scrolling or output), with its 0-based index (`State.top`). Fired at most once per animation frame. */
  onScroll?: (top: number) => void
  /** Called when the terminal gains or loses keyboard focus. */
  onFocus?: (focused: boolean) => void
  /** Called after the painter changes, including automatically when WebGPU becomes ready late or is lost. */
  onPainter?: (painter: Painter) => void
  /** Called when held modifier bits set via `holdModifiers()` change. */
  onModifiers?: (bits: number) => void
  /** Intercept keyboard events; return `false` to stop bloodterm handling the key or inserting its text. Browser shortcuts (such as Ctrl+V paste) still work. */
  onKey?: (event: KeyboardEvent) => boolean | void
  /** Return custom links for a wrapped line of text (e.g. file paths or issue numbers). */
  findLinks?: (line: string) => HostLink[] | null | undefined
  /** Handle opening a link yourself instead of opening it in a new browser tab. If an address could be read in two ways, this gets the one the user picked. */
  onLink?: (uri: string, event: Event) => void
  /** Called with the URI of the link under the mouse, or `null` when the mouse leaves it. */
  onLinkHover?: (uri: string | null) => void
}

/** Options for `openTerminal()`. The six fields below are read once and cannot be changed with `setOptions()`. */
export interface Options extends ChangingOptions {
  /** Initial columns, used until `autofit` measures the element. Default `80`. */
  cols?: number
  /** Initial rows, used until `autofit` measures the element. Default `24`. */
  rows?: number
  /** Maximum scrollback rows kept above the screen. Default `10000`. */
  history?: number
  /** Rendering backend: `'gpu'` (WebGPU), `'rows'` (page text), or `'auto'` (WebGPU when available). Default `'auto'`. */
  painter?: Painter | 'auto'
  /** UI and screen-reader strings to override; pass only the keys you want to change (see `src/options.js`). */
  words?: Record<string, string>
  /** URL of `bloodterm.wasm`, if not served beside the scripts. `pattern.wasm` (for regular-expression search) is looked for beside this URL first. */
  wasm?: string | URL
}

export interface Terminal {
  /**
   * Feed program output (string or bytes, split anywhere). Do not mutate a `Uint8Array` while `waiting > 0`.
   * If `done` is given, it runs once this output has been processed (always after `write()` returns), unless `restore()` or `close()` discards it first.
   */
  write(output: string | Uint8Array, done?: () => void): void
  /** Number of queued output bytes not yet processed; use this to throttle fast programs. */
  readonly waiting: number
  /** The terminal's root DOM element mounted inside the container. */
  readonly element: HTMLElement
  /** Remove the terminal from the page and free its resources. */
  close(): void

  /** Current grid dimensions in columns and rows. */
  readonly size: Size
  /** Columns and rows that fit inside the container element. */
  readonly fits: Size
  /** Size of one character cell, in CSS pixels. */
  readonly cell: { width: number, height: number }
  /** Set grid dimensions explicitly. */
  resize(cols: number, rows: number): void
  /** Re-measure the container element; only needed if its size changed without firing `ResizeObserver`. */
  refit(): void

  /** Current view, cursor and selection positions. */
  readonly state: State
  /** Read a kept row (`0` is the oldest), or `null` if out of range. */
  row(row: number): Row | null
  /** Drop scrollback and all rows above the cursor's row, moving it to row `0`. Does nothing while a full-screen program runs. */
  clear(): void

  /** Move keyboard focus to the terminal. */
  focus(): void
  /** Send a key by DOM `KeyboardEvent.key` name (e.g. `'ArrowUp'`); `held` bitmask adds Shift (1), Alt (2), Ctrl (4). Consumes `holdModifiers()`. */
  key(name: string, held?: number): void
  /** Send text as if typed, applying any held modifiers to a single character. */
  type(text: string): void
  /** Send text as a paste, honouring bracketed paste mode. */
  paste(text: string): void
  /** End the scrolling that goes on after a swipe in a full-screen program. Typing does so by itself; call this before you send input to the program without the terminal. */
  stopGlide(): void
  /** Latch modifier bits (Shift 1, Alt 2, Ctrl 4) for the next key press, for on-screen modifier buttons. */
  holdModifiers(bits: number): void
  /** Currently latched modifier bits from `holdModifiers()`. */
  readonly modifiers: number

  /** Currently selected text, or an empty string if nothing is selected. */
  selection(): string
  /** Currently selected text as styled HTML. */
  selectionHtml(): string
  /** Select from `from` to `to` (both cells inclusive). */
  select(from: Cell, to: Cell): void
  /** Select all kept output up to the last non-empty row. */
  selectAll(): void
  /** Clear the current selection. */
  clearSelection(): void
  /** Copy the current selection to the clipboard; resolves to whether copying succeeded. */
  copy(): Promise<boolean>
  /** Select the output of the command currently in view, when the shell emits OSC 133 prompt marks. */
  selectOutput(): boolean

  /** Find matches and jump to the nearest one above the bottom of the view. In a long history, results arrive incrementally (see `Found.searching`). */
  find(text: string, options?: FindOptions): Found
  /** Move to the next (`1`, default) or previous (`-1`) search match, wrapping around at the ends. */
  findNext(by?: 1 | -1): Found
  /** Clear search matches and highlights. */
  clearFind(): void
  /** Open the search bar, prefilled with a short single-line selection if present. */
  openFind(): void
  /** Close the search bar and clear matches. */
  closeFind(): void

  /** Whether the view stays pinned to the newest output. */
  readonly following: boolean
  /** Jump to the newest output and resume following. */
  toLatest(): void
  /** Scroll vertically by `lines` rows (negative scrolls up). */
  scrollLines(lines: number): void
  /** Scroll vertically by `pages` screenfuls (negative scrolls up). */
  scrollPages(pages: number): void
  /** Scroll so that kept row `row` (`0` is the oldest) is at the top of the view. */
  toRow(row: number): void
  /** Jump to the next (`1`) or previous (`-1`) shell prompt (OSC 133); returns whether one was found. */
  toPrompt(by: 1 | -1): boolean

  /** Export kept output as plain text; `lines` limits how many scrollback rows above the screen to include. */
  text(lines?: number): string
  /** Export kept output as terminal escape sequences that redraw it; `lines` limits scrollback rows. */
  output(lines?: number): string
  /** Export kept output as styled HTML; `lines` limits scrollback rows. */
  html(lines?: number): string
  /**
   * Snapshot the terminal (screen, history and modes) for `restore()`. Drains queued output first.
   * Pictures and the selection are not included. `lines` limits scrollback rows above the screen.
   */
  save(lines?: number): Bytes
  /**
   * Restore a snapshot from `save()`, in this terminal or a new one (or from a headless terminal).
   * Replaces visible content, discards queued output, and sends nothing to the program. Throws `TypeError` on invalid input.
   */
  restore(saved: Uint8Array): void

  /** Update options while open; pass `undefined` to restore a default. Throws `TypeError` for fixed options (`Options`). */
  setOptions(options: ChangingOptions): void
  /** Set a theme or dark/light pair; omit to restore the default Blood theme. */
  setTheme(theme?: Theme | ThemePair): void
  /** Resolved active theme, complete with every colour field as a 24-bit number. */
  readonly theme: Required<Theme>
  /** Active rendering backend: `'gpu'` or `'rows'`. */
  readonly painter: Painter
  /** Switch rendering backend; resolves to the painter actually selected. */
  usePainter(painter: Painter | 'auto'): Promise<Painter>
}

/** Mount a terminal inside `element` and resolve once it is ready to draw. */
export function openTerminal(element: HTMLElement, options?: Options): Promise<Terminal>
