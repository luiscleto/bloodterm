/**
 * The interface of xterm.js (`@xterm/xterm` 6 and some of its add-ons), as far as bloodterm covers it.
 * Use `bloodterm/terminal.css` in place of xterm.js's style sheet. What isn't covered throws an error that names it;
 * an option that isn't covered only warns on the console, once.
 */
import type { Terminal as BloodTerminal } from './terminal.js'

export interface IDisposable { dispose(): void }
/** Call it with a listener; `dispose()` of what it returns ends that. */
export interface IEvent<T> { (listener: (value: T) => any): IDisposable }
export interface ITerminalAddon extends IDisposable { activate(terminal: Terminal): void }

export type FontWeight = 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | number
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'off'

/** Colours, in any notation of CSS. Those left out come from bloodterm's own theme. */
export interface ITheme {
  foreground?: string
  background?: string
  cursor?: string
  /** Text colour inside a block cursor. */
  cursorAccent?: string
  selectionBackground?: string
  black?: string
  red?: string
  green?: string
  yellow?: string
  blue?: string
  magenta?: string
  cyan?: string
  white?: string
  brightBlack?: string
  brightRed?: string
  brightGreen?: string
  brightYellow?: string
  brightBlue?: string
  brightMagenta?: string
  brightCyan?: string
  brightWhite?: string
  /** Not covered: warns. */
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

/** What links do. Without one, a click opens them in a new tab. */
export interface ILinkHandler {
  /** Not covered: warns. Links go to web and mail addresses. */
  allowNonHttpProtocols?: boolean
  activate(event: MouseEvent, uri: string): void
  hover?(event: MouseEvent, uri: string): void
  leave?(event: MouseEvent, uri: string): void
}

/** Defaults are bloodterm's: font, size, colours, a blinking cursor and 10,000 rows of scrollback. */
export interface ITerminalOptions {
  convertEol?: boolean
  cursorBlink?: boolean
  cursorStyle?: 'block' | 'underline' | 'bar'
  disableStdin?: boolean
  fontFamily?: string
  fontSize?: number
  fontWeight?: FontWeight
  fontWeightBold?: FontWeight
  letterSpacing?: number
  lineHeight?: number
  linkHandler?: ILinkHandler | null
  minimumContrastRatio?: number
  /** Stays as it is once the terminal is there: a change warns. */
  scrollback?: number
  theme?: ITheme

  /** Ignored, as are the following: they tune how xterm.js draws, scrolls or logs. */
  allowProposedApi?: boolean
  allowTransparency?: boolean
  altClickMovesCursor?: boolean
  cursorInactiveStyle?: 'outline' | 'block' | 'bar' | 'underline' | 'none'
  cursorWidth?: number
  customGlyphs?: boolean
  documentOverride?: any
  drawBoldTextInBrightColors?: boolean
  fastScrollSensitivity?: number
  logLevel?: LogLevel
  logger?: object | null
  overviewRuler?: object
  rescaleOverlappingGlyphs?: boolean
  /** Always on. */
  screenReaderMode?: boolean
  scrollSensitivity?: number
  smoothScrollDuration?: number

  /** Of this and the following only the default is possible: another value warns, and the default stays. */
  ignoreBracketedPasteMode?: boolean
  macOptionClickForcesSelection?: boolean
  macOptionIsMeta?: boolean
  reflowCursorLine?: boolean
  rightClickSelectsWord?: boolean
  scrollOnEraseInDisplay?: boolean
  scrollOnUserInput?: boolean
  tabStopWidth?: number
  windowOptions?: object
  windowsPty?: object
  wordSeparator?: string
}

export interface ITerminalInitOnlyOptions {
  /** Default `80`. */
  cols?: number
  /** Default `24`. */
  rows?: number
  /** bloodterm's own: the URL of `bloodterm.wasm`, if it is not served beside the scripts. */
  wasm?: string | URL
}

/** Counted from 0; the end's column is the one after the last. */
export interface IBufferCellPosition { x: number, y: number }
export interface IBufferRange { start: IBufferCellPosition, end: IBufferCellPosition }

export interface IBufferCell {
  getChars(): string
  /** The last character's code point, if the cell holds several. */
  getCode(): number
  /** 2 for a wide character, 0 for its second half. */
  getWidth(): number
}

export interface IBufferLine {
  readonly isWrapped: boolean
  readonly length: number
  getCell(x: number): IBufferCell | undefined
  translateToString(trimRight?: boolean, startColumn?: number, endColumn?: number): string
}

/** Only the one that is shown can be read. */
export interface IBuffer {
  readonly type: 'normal' | 'alternate'
  readonly cursorX: number
  readonly cursorY: number
  readonly viewportY: number
  readonly baseY: number
  readonly length: number
  getLine(y: number): IBufferLine | undefined
}

export interface IBufferNamespace {
  readonly active: IBuffer
  readonly normal: IBuffer
  readonly alternate: IBuffer
}

/** Characters are always as wide as in today's Unicode. */
export interface IUnicodeHandling {
  /** Ignored: the widths are built in. */
  register(provider: object): void
  readonly versions: ReadonlyArray<string>
  activeVersion: string
}

export class Terminal implements IDisposable {
  constructor(options?: ITerminalOptions & ITerminalInitOnlyOptions)
  /**
   * bloodterm's own: its terminal once it is there, for what this interface lacks. Rejects if it can't open.
   * What is written and set before waits for it.
   */
  readonly ready: Promise<BloodTerminal>

  /** There after `open()`. */
  readonly element: HTMLElement | undefined
  /** There after `ready`. */
  readonly textarea: HTMLTextAreaElement | undefined
  readonly cols: number
  readonly rows: number
  readonly buffer: IBufferNamespace
  readonly unicode: IUnicodeHandling
  get options(): ITerminalOptions
  set options(options: ITerminalOptions)

  readonly onBell: IEvent<void>
  /** Mouse reports that are no UTF-8. */
  readonly onBinary: IEvent<string>
  readonly onData: IEvent<string>
  /** `key` is what is sent, or would be with `disableStdin`. */
  readonly onKey: IEvent<{ key: string, domEvent: KeyboardEvent }>
  readonly onResize: IEvent<{ cols: number, rows: number }>
  readonly onScroll: IEvent<number>
  readonly onSelectionChange: IEvent<void>
  readonly onTitleChange: IEvent<string>
  readonly onWriteParsed: IEvent<void>

  open(parent: HTMLElement): void
  dispose(): void
  loadAddon(addon: ITerminalAddon): void
  resize(columns: number, rows: number): void

  write(data: string | Uint8Array, callback?: () => void): void
  writeln(data: string | Uint8Array, callback?: () => void): void
  /** Drops everything above the cursor's row; does nothing while a full-screen program runs. */
  clear(): void
  reset(): void
  /** Does nothing: bloodterm draws by itself. */
  refresh(start: number, end: number): void
  /** Does nothing: bloodterm draws by itself. */
  clearTextureAtlas(): void

  focus(): void
  blur(): void
  input(data: string, wasUserInput?: boolean): void
  paste(data: string): void
  /** Return `false` to keep a key from the terminal. Called for presses and releases. */
  attachCustomKeyEventHandler(handler: (event: KeyboardEvent) => boolean): void

  hasSelection(): boolean
  getSelection(): string
  getSelectionPosition(): IBufferRange | undefined
  clearSelection(): void
  select(column: number, row: number, length: number): void
  selectAll(): void
  selectLines(start: number, end: number): void

  scrollLines(amount: number): void
  scrollPages(pageCount: number): void
  scrollToTop(): void
  scrollToBottom(): void
  scrollToLine(line: number): void
}

export interface ITerminalDimensions { cols: number, rows: number }

/** `@xterm/addon-fit` */
export class FitAddon implements ITerminalAddon {
  activate(terminal: Terminal): void
  dispose(): void
  fit(): void
  proposeDimensions(): ITerminalDimensions | undefined
}

/** `@xterm/addon-attach` */
export class AttachAddon implements ITerminalAddon {
  constructor(socket: WebSocket, options?: { bidirectional?: boolean })
  activate(terminal: Terminal): void
  dispose(): void
}

export interface ISearchOptions {
  regex?: boolean
  wholeWord?: boolean
  caseSensitive?: boolean
  incremental?: boolean
  /** Ignored: the colours come from bloodterm's theme. */
  decorations?: object
}

/** `@xterm/addon-search`. A new search starts with the match nearest to the end of the view. In a long history, and for the first `regex`, `findNext` and `findPrevious` can return `true` before anything is found: `onDidChangeResults` tells the end. */
export class SearchAddon implements ITerminalAddon {
  activate(terminal: Terminal): void
  dispose(): void
  findNext(term: string, searchOptions?: ISearchOptions): boolean
  findPrevious(term: string, searchOptions?: ISearchOptions): boolean
  clearDecorations(): void
  readonly onDidChangeResults: IEvent<{ resultIndex: number, resultCount: number }>
}

/** `@xterm/addon-web-links`. Links are found without it; it says what a click does. */
export class WebLinksAddon implements ITerminalAddon {
  constructor(handler?: (event: MouseEvent, uri: string) => void, options?: {
    hover?(event: MouseEvent, uri: string): void
    leave?(event: MouseEvent, uri: string): void
    /** Not covered: warns. */
    urlRegex?: RegExp
  })
  activate(terminal: Terminal): void
  dispose(): void
}

/** `@xterm/addon-serialize` */
export class SerializeAddon implements ITerminalAddon {
  activate(terminal: Terminal): void
  dispose(): void
  serialize(options?: { scrollback?: number }): string
  serializeAsHTML(options?: { scrollback?: number, onlySelection?: boolean, includeGlobalBackground?: boolean }): string
}
