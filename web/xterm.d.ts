/**
 * xterm.js compatibility layer (`@xterm/xterm` 6 and common add-ons), backed by bloodterm.
 * Include `bloodterm/terminal.css` instead of xterm.js's stylesheet.
 * Unsupported APIs throw an error naming what is missing; unsupported options warn once on the console and are ignored.
 */
import type { Terminal as BloodTerminal } from './terminal.js'

/** Handle returned by event subscriptions and add-ons; call `dispose()` to unsubscribe or clean up. */
export interface IDisposable {
  /** Unsubscribe the listener or release resources. */
  dispose(): void
}

/** Event subscription function; pass a listener and call `dispose()` on the returned handle to unsubscribe. */
export interface IEvent<T> { (listener: (value: T) => any): IDisposable }

/** Add-on attached to a `Terminal` via `loadAddon()`. */
export interface ITerminalAddon extends IDisposable {
  /** Attach this add-on to `terminal`. */
  activate(terminal: Terminal): void
}

/** Font weight as a CSS keyword, numeric string or number. */
export type FontWeight = 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | number
/** xterm.js log level option (accepted and ignored by bloodterm). */
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'off'

/** Colour palette in any CSS colour notation. Omitted or invalid colours fall back to bloodterm's default theme. */
export interface ITheme {
  /** Default text colour. */
  foreground?: string
  /** Default background colour. */
  background?: string
  /** Cursor colour. */
  cursor?: string
  /** Text colour drawn inside a block cursor. */
  cursorAccent?: string
  /** Selection highlight colour (alpha controls opacity). */
  selectionBackground?: string
  /** ANSI colour 0 (black). */
  black?: string
  /** ANSI colour 1 (red). */
  red?: string
  /** ANSI colour 2 (green). */
  green?: string
  /** ANSI colour 3 (yellow). */
  yellow?: string
  /** ANSI colour 4 (blue). */
  blue?: string
  /** ANSI colour 5 (magenta). */
  magenta?: string
  /** ANSI colour 6 (cyan). */
  cyan?: string
  /** ANSI colour 7 (white). */
  white?: string
  /** ANSI colour 8 (bright black). */
  brightBlack?: string
  /** ANSI colour 9 (bright red). */
  brightRed?: string
  /** ANSI colour 10 (bright green). */
  brightGreen?: string
  /** ANSI colour 11 (bright yellow). */
  brightYellow?: string
  /** ANSI colour 12 (bright blue). */
  brightBlue?: string
  /** ANSI colour 13 (bright magenta). */
  brightMagenta?: string
  /** ANSI colour 14 (bright cyan). */
  brightCyan?: string
  /** ANSI colour 15 (bright white). */
  brightWhite?: string
  /** Unsupported: warns once if non-empty. */
  extendedAnsi?: string[]
  /** Ignored. */
  selectionForeground?: string
  /** Ignored. */
  selectionInactiveBackground?: string
  /** Ignored. */
  scrollbarSliderBackground?: string
  /** Ignored. */
  scrollbarSliderHoverBackground?: string
  /** Ignored. */
  scrollbarSliderActiveBackground?: string
  /** Ignored. */
  overviewRulerBorder?: string
}

/** Custom handler for link clicks and hover. Without one, clicking a link opens it in a new browser tab. */
export interface ILinkHandler {
  /** Unsupported: warns once if `true`. Links are limited to `http`, `https` and `mailto`. */
  allowNonHttpProtocols?: boolean
  /** Called when a link is clicked or tapped and confirmed. */
  activate(event: MouseEvent, uri: string): void
  /** Called when the mouse moves over a link. */
  hover?(event: MouseEvent, uri: string): void
  /** Called when the mouse leaves a link. */
  leave?(event: MouseEvent, uri: string): void
}

/**
 * Terminal options. Defaults are bloodterm's own (font, size, colours, blinking cursor and 10,000 rows of scrollback).
 */
export interface ITerminalOptions {
  /** Convert `\n` in `write()` input to `\r\n`. Default `false`. */
  convertEol?: boolean
  /** Blink the cursor until a program changes it. Default `true`. */
  cursorBlink?: boolean
  /** Default cursor shape until a program changes it. Default `'block'`. */
  cursorStyle?: 'block' | 'underline' | 'bar'
  /** Stop sending user input to `onData` and `onBinary` (`onKey` still fires). Also disables the tap keyboard on touch devices. Default `false`. */
  disableStdin?: boolean
  /** CSS `font-family` list for terminal text. */
  fontFamily?: string
  /** Font size in pixels. Default `14`. */
  fontSize?: number
  /** Font weight for regular text. Default `'normal'` (`400`). */
  fontWeight?: FontWeight
  /** Font weight for bold text. Default `'bold'` (`700`). */
  fontWeightBold?: FontWeight
  /** Extra horizontal spacing per cell, in pixels. Default `0`. */
  letterSpacing?: number
  /** Row height as a multiple of the font's height. Default `1`. */
  lineHeight?: number
  /** Custom handler for link activation and hover, or `null` to restore default tab opening. */
  linkHandler?: ILinkHandler | null
  /** Minimum contrast ratio (1 to 21) for program-coloured text. Default `1`. */
  minimumContrastRatio?: number
  /** Maximum scrollback rows kept above the screen. Default `10000`. Read once when opening; changing it later warns. */
  scrollback?: number
  /** Colour palette. Omitted fields fall back to bloodterm's default theme. */
  theme?: ITheme

  /** Ignored: tunes xterm.js internals or requests behaviour always enabled in bloodterm. */
  allowProposedApi?: boolean
  /** Ignored. */
  allowTransparency?: boolean
  /** Ignored. */
  altClickMovesCursor?: boolean
  /** Ignored. */
  cursorInactiveStyle?: 'outline' | 'block' | 'bar' | 'underline' | 'none'
  /** Ignored. */
  cursorWidth?: number
  /** Ignored. */
  customGlyphs?: boolean
  /** Ignored. */
  documentOverride?: any
  /** Ignored. */
  drawBoldTextInBrightColors?: boolean
  /** Ignored. */
  fastScrollSensitivity?: number
  /** Ignored. */
  logLevel?: LogLevel
  /** Ignored. */
  logger?: object | null
  /** Ignored. */
  overviewRuler?: object
  /** Ignored. */
  rescaleOverlappingGlyphs?: boolean
  /** Ignored: screen-reader announcements are always enabled in bloodterm. */
  screenReaderMode?: boolean
  /** Ignored. */
  scrollSensitivity?: number
  /** Ignored. */
  smoothScrollDuration?: number

  /** Fixed at its default (`false`): any other value warns once and is ignored. */
  ignoreBracketedPasteMode?: boolean
  /** Fixed at its default (`false`): any other value warns once and is ignored. */
  macOptionClickForcesSelection?: boolean
  /** Fixed at its default (`false`): any other value warns once and is ignored. */
  macOptionIsMeta?: boolean
  /** Fixed at its default (`false`): any other value warns once and is ignored. */
  reflowCursorLine?: boolean
  /** Fixed at its default (`false`): any other value warns once and is ignored. */
  rightClickSelectsWord?: boolean
  /** Fixed at its default (`false`): any other value warns once and is ignored. */
  scrollOnEraseInDisplay?: boolean
  /** Fixed at its default (`true`): any other value warns once and is ignored. */
  scrollOnUserInput?: boolean
  /** Fixed at its default (`8`): any other value warns once and is ignored. */
  tabStopWidth?: number
  /** Fixed at its default (`{}`): non-empty values warn once and are ignored. */
  windowOptions?: object
  /** Fixed at its default (`{}`): non-empty values warn once and are ignored. */
  windowsPty?: object
  /** Fixed at its default: any other value warns once and is ignored. */
  wordSeparator?: string
}

/** Options accepted only by the `Terminal` constructor. */
export interface ITerminalInitOnlyOptions {
  /** Initial columns. Default `80`. */
  cols?: number
  /** Initial rows. Default `24`. */
  rows?: number
  /** bloodterm extension: URL of `bloodterm.wasm` if it is not served beside the scripts. */
  wasm?: string | URL
}

/** 0-based cell position in the buffer (`x` is column, `y` is row from the oldest kept row). */
export interface IBufferCellPosition { x: number, y: number }
/** Buffer range from `start` (inclusive) to `end` (`end.x` is exclusive, matching xterm.js). */
export interface IBufferRange { start: IBufferCellPosition, end: IBufferCellPosition }

/** One cell read from an `IBufferLine`. Style getters are not implemented and throw if accessed. */
export interface IBufferCell {
  /** Text stored in this cell, or `''` for an empty cell or the trailing half of a wide character. */
  getChars(): string
  /** Unicode code point of the last character in this cell, or `0` if empty. */
  getCode(): number
  /** Cell width: `1` for normal or empty cells, `2` for wide characters, `0` for the trailing half of a wide character. */
  getWidth(): number
}

/** One row read from an `IBuffer`. */
export interface IBufferLine {
  /** Whether this row continues from the row above. */
  readonly isWrapped: boolean
  /** Number of columns in the row. */
  readonly length: number
  /** Read the cell at 0-based column `x`, or `undefined` if out of range. */
  getCell(x: number): IBufferCell | undefined
  /** Return the row's text; pass `trimRight: true` to strip trailing spaces, and `startColumn`/`endColumn` to slice columns. */
  translateToString(trimRight?: boolean, startColumn?: number, endColumn?: number): string
}

/** View of the normal or alternate screen buffer. Only the currently active buffer can be read; reading the inactive one throws. */
export interface IBuffer {
  /** Which buffer this is: `'normal'` or `'alternate'`. */
  readonly type: 'normal' | 'alternate'
  /** 0-based cursor column. */
  readonly cursorX: number
  /** 0-based cursor row within the visible viewport. */
  readonly cursorY: number
  /** 0-based index of the top row currently in view. */
  readonly viewportY: number
  /** 0-based index of the first row of the screen (number of scrollback rows above it). */
  readonly baseY: number
  /** Total rows in this buffer (scrollback plus screen). */
  readonly length: number
  /** Read the 0-based row `y`, or `undefined` if out of range. */
  getLine(y: number): IBufferLine | undefined
}

/** Access to the normal, alternate and currently active screen buffers. */
export interface IBufferNamespace {
  /** Whichever buffer is currently shown (`normal` or `alternate`). */
  readonly active: IBuffer
  /** Primary buffer (throws if read while the alternate screen is active). */
  readonly normal: IBuffer
  /** Alternate screen buffer used by full-screen programs (throws if read while the normal screen is active). */
  readonly alternate: IBuffer
}

/** Unicode width configuration stub. bloodterm always uses current Unicode widths, including joined emoji. */
export interface IUnicodeHandling {
  /** Ignored: Unicode character widths are built in. */
  register(provider: object): void
  /** Supported version names (`'11'`, `'15'`, `'15-graphemes'`). */
  readonly versions: ReadonlyArray<string>
  /** Active version label. Defaults to `'15-graphemes'`; setting an unlisted version throws. */
  activeVersion: string
}

/** xterm.js-compatible terminal backed by bloodterm. Calls made before `ready` resolves are queued in order. */
export class Terminal implements IDisposable {
  constructor(options?: ITerminalOptions & ITerminalInitOnlyOptions)
  /**
   * bloodterm extension: resolves to the underlying bloodterm `Terminal` once open, or rejects if opening fails.
   * Writes and calls made before it resolves wait in order.
   */
  readonly ready: Promise<BloodTerminal>

  /** Root `.xterm` element, available after `open()`. */
  readonly element: HTMLElement | undefined
  /** Hidden input `<textarea>`, available after `ready` resolves. */
  readonly textarea: HTMLTextAreaElement | undefined
  /** Current grid width in columns. */
  readonly cols: number
  /** Current grid height in rows. */
  readonly rows: number
  /** Screen buffers (`active`, `normal`, `alternate`). */
  readonly buffer: IBufferNamespace
  /** Unicode width configuration stub. */
  readonly unicode: IUnicodeHandling
  /** Current terminal options; setting properties updates the open terminal. */
  get options(): ITerminalOptions
  set options(options: ITerminalOptions)

  /** Fired when a program rings the bell. */
  readonly onBell: IEvent<void>
  /** Fired with non-UTF-8 input bytes (such as legacy mouse reports past column 95) as a Latin-1 string. */
  readonly onBinary: IEvent<string>
  /** Fired with UTF-8 user input and terminal replies to send to the program. */
  readonly onData: IEvent<string>
  /** Fired on key presses that produce data; `key` is the string sent (or that would be sent when `disableStdin` is `true`). */
  readonly onKey: IEvent<{ key: string, domEvent: KeyboardEvent }>
  /** Fired when the grid dimensions change. */
  readonly onResize: IEvent<{ cols: number, rows: number }>
  /** Fired when the top visible row changes, with the new `viewportY`. */
  readonly onScroll: IEvent<number>
  /** Fired when the text selection changes or is cleared. */
  readonly onSelectionChange: IEvent<void>
  /** Fired when a program changes the window title. */
  readonly onTitleChange: IEvent<string>
  /** Fired after queued writes have been processed, at most once per animation frame. */
  readonly onWriteParsed: IEvent<void>

  /** Mount the terminal inside `parent`. */
  open(parent: HTMLElement): void
  /** Dispose all loaded add-ons, close the terminal and remove it from the DOM. */
  dispose(): void
  /** Activate an add-on and tie its lifecycle to this terminal. */
  loadAddon(addon: ITerminalAddon): void
  /** Set the grid size in columns (2–1000) and rows (1–1000). */
  resize(columns: number, rows: number): void

  /** Write program output (string or `Uint8Array`); `callback` runs once this chunk is processed. */
  write(data: string | Uint8Array, callback?: () => void): void
  /** Write program output followed by `\r\n`; `callback` runs once processed. */
  writeln(data: string | Uint8Array, callback?: () => void): void
  /** Clear scrollback and all rows above the cursor's row. Does nothing while a full-screen program runs. */
  clear(): void
  /** Reset the terminal state and clear scrollback. */
  reset(): void
  /** No-op: bloodterm redraws automatically. */
  refresh(start: number, end: number): void
  /** No-op: bloodterm manages its own glyph cache. */
  clearTextureAtlas(): void

  /** Focus the terminal for keyboard input. */
  focus(): void
  /** Remove keyboard focus from the terminal. */
  blur(): void
  /** Send input text; with `wasUserInput: true` (default) goes through terminal typing, with `false` emits `onData` directly. */
  input(data: string, wasUserInput?: boolean): void
  /** Paste text into the terminal, honouring bracketed paste mode. */
  paste(data: string): void
  /** Intercept keyboard events; return `false` to prevent bloodterm from handling the key. Called for `keydown` and `keyup`. */
  attachCustomKeyEventHandler(handler: (event: KeyboardEvent) => boolean): void

  /** Whether any text is currently selected. */
  hasSelection(): boolean
  /** Return the currently selected text, or `''` if none. */
  getSelection(): string
  /** Return the selection's buffer range (`end.x` exclusive), or `undefined` if nothing is selected. */
  getSelectionPosition(): IBufferRange | undefined
  /** Clear the current selection. */
  clearSelection(): void
  /** Select `length` columns starting at 0-based `column` and `row`, wrapping onto following rows. */
  select(column: number, row: number, length: number): void
  /** Select all kept output up to the last non-empty row. */
  selectAll(): void
  /** Select whole rows from `start` to `end` (both inclusive, 0-based). */
  selectLines(start: number, end: number): void

  /** Scroll vertically by `amount` rows (negative scrolls up). */
  scrollLines(amount: number): void
  /** Scroll vertically by `pageCount` screenfuls (negative scrolls up). */
  scrollPages(pageCount: number): void
  /** Scroll to the oldest kept row (`0`). */
  scrollToTop(): void
  /** Scroll to the newest output and resume following. */
  scrollToBottom(): void
  /** Scroll so that 0-based row `line` is at the top of the view. */
  scrollToLine(line: number): void
}

/** Proposed grid size returned by `FitAddon.proposeDimensions()`. */
export interface ITerminalDimensions { cols: number, rows: number }

/** `@xterm/addon-fit` equivalent: sizes the terminal to fit its parent element. */
export class FitAddon implements ITerminalAddon {
  /** Attach this add-on to `terminal`. */
  activate(terminal: Terminal): void
  /** Detach this add-on from the terminal. */
  dispose(): void
  /** Resize the terminal to fit its parent element, and re-fit automatically when fonts or pinch size change. */
  fit(): void
  /** Calculate the columns and rows that fit inside the parent element, or `undefined` if not mounted or zero-sized. */
  proposeDimensions(): ITerminalDimensions | undefined
}

/** `@xterm/addon-attach` equivalent: connects a `Terminal` to a `WebSocket`. */
export class AttachAddon implements ITerminalAddon {
  /** Connect `socket` to the terminal. Set `bidirectional: false` for read-only output. */
  constructor(socket: WebSocket, options?: { bidirectional?: boolean })
  /** Attach socket listeners to `terminal`. */
  activate(terminal: Terminal): void
  /** Detach socket listeners from the terminal. */
  dispose(): void
}

/** Options for `SearchAddon.findNext()` and `findPrevious()`. */
export interface ISearchOptions {
  /** Treat the search term as a regular expression. Default `false`. */
  regex?: boolean
  /** Match whole words only. Default `false`. */
  wholeWord?: boolean
  /** Match letter case. Default `false`. */
  caseSensitive?: boolean
  /** Start a fresh search instead of stepping when the term is unchanged. Default `false`. */
  incremental?: boolean
  /** Ignored: match highlight colours come from bloodterm's theme. */
  decorations?: object
}

/**
 * `@xterm/addon-search` equivalent. A new search jumps to the match nearest the bottom of the view.
 * In a long history, or while `pattern.wasm` loads for the first `regex`, `findNext()` and `findPrevious()`
 * can return `true` before results arrive; `onDidChangeResults` fires as matches are found.
 */
export class SearchAddon implements ITerminalAddon {
  /** Attach this add-on to `terminal`. */
  activate(terminal: Terminal): void
  /** Detach this add-on from the terminal. */
  dispose(): void
  /** Search for `term` or step to the next match; returns whether matches exist or a search is still running. */
  findNext(term: string, searchOptions?: ISearchOptions): boolean
  /** Search for `term` or step to the previous match; returns whether matches exist or a search is still running. */
  findPrevious(term: string, searchOptions?: ISearchOptions): boolean
  /** Clear search highlights and reset the current search. */
  clearDecorations(): void
  /** Fired when search matches or the active match index change. */
  readonly onDidChangeResults: IEvent<{ resultIndex: number, resultCount: number }>
}

/** `@xterm/addon-web-links` equivalent. bloodterm already detects links; this add-on overrides click and hover handlers. */
export class WebLinksAddon implements ITerminalAddon {
  /** Supply custom click (`handler`) and optional `hover`/`leave` callbacks. `urlRegex` is unsupported and warns once. */
  constructor(handler?: (event: MouseEvent, uri: string) => void, options?: {
    hover?(event: MouseEvent, uri: string): void
    leave?(event: MouseEvent, uri: string): void
    /** Unsupported: warns once. */
    urlRegex?: RegExp
  })
  /** Attach this add-on to `terminal`. */
  activate(terminal: Terminal): void
  /** Remove this add-on's link handlers from the terminal. */
  dispose(): void
}

/** `@xterm/addon-serialize` equivalent: exports terminal contents as escape sequences or styled HTML. */
export class SerializeAddon implements ITerminalAddon {
  /** Attach this add-on to `terminal`. */
  activate(terminal: Terminal): void
  /** Detach this add-on from the terminal. */
  dispose(): void
  /** Export terminal state (screen, scrollback and modes) as a string; `scrollback` limits scrollback rows. Other options throw. */
  serialize(options?: { scrollback?: number }): string
  /** Export terminal contents (or only the selection when `onlySelection` is `true`) as styled HTML. `includeGlobalBackground` is accepted and ignored. */
  serializeAsHTML(options?: { scrollback?: number, onlySelection?: boolean, includeGlobalBackground?: boolean }): string
}
