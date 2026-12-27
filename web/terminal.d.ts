/** A colour as a number (0xdc1f3a) or as text ('#dc1f3a'). */
export type Color = number | string

/** Colours. What is left out comes from the default theme, `BLOOD` in theme.js. */
export interface Theme {
  /** Display name of the theme. */
  name?: string
  /** Whether it is one for dark surroundings. */
  isDark?: boolean
  /** Default text colour. */
  ink?: Color
  /** Default background colour. */
  base?: Color
  /** Cursor colour. */
  cursor?: Color
  /** Text colour inside a block cursor. */
  cursorText?: Color
  /** Selection colour, laid over the text with `pickStrength`. */
  pick?: Color
  /** Opacity of the selection overlay, 0 to 1. */
  pickStrength?: number
  /** Highlight colour for search matches. */
  match?: Color
  /** Underline colour for hovered or tapped links. */
  link?: Color
  /** Everything the terminal adds itself: handles, bars, progress. */
  accent?: Color
  /** The sixteen ANSI colours used by programs. */
  ansi?: Color[]
  /** Any CSS background, shown behind the text. */
  backdrop?: string
}
/** Two themes that follow the system colour scheme. */
export interface ThemePair { dark: Theme, light: Theme }

/** Grid dimensions in columns and rows. */
export interface Size { cols: number, rows: number }
/** Search match count and 0-based index of the current match (-1 if none). `wrong` if it is no regular expression. */
export interface Found { count: number, index: number, wrong?: boolean }
/** How `find` compares. With `pattern` the text is a regular expression, in time that grows only with the text. */
export interface FindOptions { matchCase?: boolean, wholeWord?: boolean, pattern?: boolean }
/** Link range in a line (UTF-16 offsets, `to` exclusive) and its target. */
export interface HostLink { from: number, to: number, uri: string }
/** Drawing backend: WebGPU canvas or DOM page text. */
export type Painter = 'gpu' | 'rows'

/**
 * tmux's control mode: it starts; a pane printed something; a command was answered (`asked`: one of this client;
 * `cut`: the text was too long); other news, such as '%window-add @1'; it ends, with tmux's reason if there is one.
 */
export type TmuxEvent =
  | { kind: 'start' | 'news' | 'end', text: string }
  | { kind: 'output', pane: number, bytes: Uint8Array }
  | { kind: 'answer', ok: boolean, asked: boolean, cut: boolean, text: string }

/** Options that `setOptions` can change. options.js has the defaults. */
export interface ChangingOptions {
  /** Columns and rows follow the element's size. */
  autofit?: boolean
  /** CSS font-family list for terminal text. */
  fontFamily?: string
  /** Font size in pixels. */
  fontSize?: number
  /** Two fingers change the text's size. False leaves pinching to the page. */
  pinchText?: boolean
  /** Regular text font weight. */
  fontWeight?: number
  /** Bold text font weight. */
  fontWeightBold?: number
  /** Row height as a multiple of the font's own height. */
  lineHeight?: number
  /** Extra horizontal space per cell, in pixels. */
  letterSpacing?: number
  /** Horizontal padding beside the text, in pixels. */
  paddingX?: number
  /** Vertical padding above and below the text, in pixels. */
  paddingY?: number

  /** Draws words in Arabic, Hindi and other joining scripts whole, right to left where they are. */
  joinLetters?: boolean
  /** Signs that the font joins, such as an arrow for `=>`, are drawn joined. Those under the cursor stay apart, and with `letterSpacing` all do. Default false. */
  ligatures?: boolean
  /** Theme or dark/light pair; defaults to Blood. */
  theme?: Theme | ThemePair
  /** 1 to 21. 4.5 makes any text a program colours readable. */
  minimumContrast?: number
  /** Cursor shape, until a program sets it. */
  cursorStyle?: 'block' | 'underline' | 'bar'
  /** Whether the cursor blinks, until a program sets it. Defaults to true. */
  cursorBlink?: boolean
  /** Draws a short trail when a block cursor jumps. */
  cursorTrail?: boolean
  /** Text that a program lets blink does so, until nobody has typed for a while, and never where the system asks for less motion. False draws it steady. Default true. */
  blinkText?: boolean
  /** Shows beside prompts whether each command failed (OSC 133). */
  commandMarks?: boolean
  /** Flashes an edge glow when a program rings the bell. */
  bell?: boolean
  /** Shows a progress bar at the top (OSC 9;4). */
  progress?: boolean

  /** Ignores typed keys, text and pastes. */
  readOnly?: boolean
  /** Whether a tap opens the phone's keyboard. */
  touchKeyboard?: boolean
  /** Whether a plain click opens a link, or only with Ctrl or Command. */
  linkClick?: 'plain' | 'ctrl'
  /** Allowed URI schemes for program links; plain text only detects http, https and mailto. */
  schemes?: string[]
  /** Programs may show pictures (Kitty, Sixel). Off, a program that asks gets no answer, and pictures already there go. */
  pictures?: boolean
  /** Programs may write text to the clipboard (OSC 52). */
  programCopies?: boolean
  /** Lets programs read the clipboard (OSC 52); without it they can't. */
  readClipboard?: (which: string) => string | Promise<string>

  /**
   * Bytes for the program, and who they are from: the 'user' (typed text, keys, pastes and the mouse) or
   * the 'terminal' itself (answers to the program's questions, and that the focus came or went).
   */
  onData?: (bytes: Uint8Array, from: 'user' | 'terminal') => void
  /** Called when columns or rows change. */
  onSize?: (size: Size) => void
  /** Called after two fingers changed the text's size, in pixels. */
  onFontSize?: (px: number) => void
  /** Called with the size that would fit when `autofit` is off. */
  onFit?: (size: Size) => void
  /** Called when the program sets the window title. */
  onTitle?: (title: string) => void
  /** Called with the program's current folder, usually a file: address. */
  onFolder?: (address: string) => void
  /** Called when the program rings the bell. */
  onBell?: () => void
  /** Called for program notifications (OSC 9, 99, 777). */
  onNotify?: (note: { title: string, body: string }) => void
  /** Called when the program reports progress (OSC 9;4). */
  onProgress?: (progress: { state: 'none' | 'normal' | 'error' | 'unknown' | 'paused', percent: number | null }) => void
  /** Called on shell prompt marks (OSC 133). */
  onMark?: (mark: { kind: 'prompt' | 'command' | 'output' | 'end', code: number | null }) => void
  /** Called after text is written to the clipboard. */
  onCopy?: (text: string) => void
  /** Called when search results or the current match change. */
  onFind?: (found: Found) => void
  /** Called after the selection changed; `selected` is false when nothing is selected. */
  onSelection?: (selected: boolean) => void
  /** Called when the view starts or stops staying at the newest output. */
  onFollowing?: (following: boolean) => void
  /** Called when the terminal gets or loses keyboard focus. */
  onFocus?: (focused: boolean) => void
  /** Called after the painter changed, also by itself when the graphics card is lost. */
  onPainter?: (painter: Painter) => void
  /** Called when held modifier bits from `holdModifiers` change. */
  onModifiers?: (bits: number) => void
  /** Return false to keep a key from the terminal. */
  onKey?: (event: KeyboardEvent) => boolean | void
  /** Returns host-defined links in a wrapped line of text. */
  findLinks?: (line: string) => HostLink[] | null | undefined
  /** Handles opening a link instead of opening it in a new tab. */
  onLink?: (uri: string, event: Event) => void
  /**
   * What tmux says in control mode (`tmux -CC`). While that is on, nothing of it is shown and nothing typed
   * is sent; without this, a button offers to detach. Commands for tmux go to the program, each as a line.
   * `openTerminal` of tmux.js makes windows and panes of all this.
   */
  onTmux?: (event: TmuxEvent) => void
}

export interface Options extends ChangingOptions {
  /** Initial columns, until `autofit` measures the element. */
  cols?: number
  /** Initial rows, until `autofit` measures the element. */
  rows?: number
  /** Maximum scrollback rows kept above the screen. */
  history?: number
  /** 'gpu' (WebGPU), 'rows' (page text), or 'auto' (WebGPU where available). */
  painter?: Painter | 'auto'
  /** UI and screen-reader strings to override; see options.js for keys. */
  words?: Record<string, string>
  /** Address of bloodterm.wasm, if it isn't beside these files. */
  wasm?: string | URL
}

export interface Terminal {
  /** Feeds program output (string or bytes, split anywhere); don't mutate a Uint8Array while `waiting > 0`. */
  write(output: string | Uint8Array): void
  /** Queued output bytes not yet processed; throttle the program while this grows. */
  readonly waiting: number
  /** The terminal's root element inside the host container. */
  readonly element: HTMLElement
  /** Removes the terminal from the page and frees its memory. */
  close(): void

  /** Current columns and rows. */
  readonly size: Size
  /** Columns and rows that fit in the element. */
  readonly fits: Size
  /** Size of one character's cell, in pixels. */
  readonly cell: { width: number, height: number }
  /** Sets columns and rows explicitly. */
  resize(cols: number, rows: number): void
  /** Measures the element again; needed only if its size changed unseen. */
  refit(): void

  /** Moves keyboard focus to the terminal. */
  focus(): void
  /** Sends a key by browser name (e.g. 'ArrowUp'); `held` adds Shift 1, Alt 2, Ctrl 4. */
  key(name: string, held?: number): void
  /** Sends text as if typed, applying held modifiers to a single character. */
  type(text: string): void
  /** Sends text as a paste, respecting bracketed paste mode. */
  paste(text: string): void
  /** Holds Shift 1, Alt 2, Ctrl 4 for the next key, for on-screen buttons. */
  holdModifiers(bits: number): void
  /** Currently held modifier bits from `holdModifiers`. */
  readonly modifiers: number

  /** Selected text, or empty if nothing is selected. */
  selection(): string
  /** Selected text as styled HTML. */
  selectionHtml(): string
  /** Selects all kept output up to the last non-empty row. */
  selectAll(): void
  /** Clears the current selection. */
  clearSelection(): void
  /** Copies the selection to the clipboard; returns whether it succeeded. */
  copy(): Promise<boolean>
  /** Selects what the command in view printed, where a shell marks its prompts (OSC 133). */
  selectOutput(): boolean

  /** Finds all matches and moves to the nearest one above the view's end. */
  find(text: string, options?: FindOptions): Found
  /** Steps to the next match: 1 goes down, -1 goes up. */
  findNext(by?: 1 | -1): Found
  /** Clears active search highlights and matches. */
  clearFind(): void
  /** Opens the search bar, prefilled with a single-line selection if short. */
  openFind(): void
  /** Closes the search bar and clears matches. */
  closeFind(): void

  /** Whether the view stays pinned to the newest output. */
  readonly following: boolean
  /** Jumps to the newest output and resumes following. */
  toLatest(): void
  /** Scrolls by this many rows (negative goes up). */
  scrollLines(lines: number): void
  /** Scrolls by this many pages (negative goes up). */
  scrollPages(pages: number): void
  /** Jumps to the next prompt (1 down, -1 up); returns whether one exists. */
  toPrompt(by: 1 | -1): boolean

  /** All kept output as plain text; `lines` limits scrollback rows above the screen. */
  text(lines?: number): string
  /** All kept output as escape sequences that redraw it; `lines` limits scrollback rows. */
  output(lines?: number): string
  /** All kept output as styled HTML; `lines` limits scrollback rows. */
  html(lines?: number): string
  /**
   * The whole terminal as output: give it to `write` of any bloodterm to go on from there, also after a
   * reload. It replaces what that terminal shows, and says nothing to the program. Pictures and the
   * selection aren't in it. `history` limits the rows above the screen.
   */
  save(options?: { history?: number }): Uint8Array

  /** Updates any option in ChangingOptions while the terminal is open. */
  setOptions(options: ChangingOptions): void
  /** Sets a theme or dark/light pair; omit to restore Blood. */
  setTheme(theme?: Theme | ThemePair): void
  /** Resolved theme, complete and with every colour as a number. */
  readonly theme: Required<Theme>
  /** Active painter: 'gpu' or 'rows'. */
  readonly painter: Painter
  /** Switches painter; returns the painter actually chosen. */
  usePainter(painter: Painter | 'auto'): Promise<Painter>
}

/** Creates a terminal inside `element` and resolves once ready to draw. */
export function openTerminal(element: HTMLElement, options?: Options): Promise<Terminal>
