import type { Bytes, Size, Theme } from './terminal.js'

/** Options for `openHeadless()`. */
export interface HeadlessOptions {
  /** Initial columns. Default `80`. */
  cols?: number
  /** Initial rows. Default `24`. */
  rows?: number
  /** Maximum scrollback rows kept above the screen. Default `10000`. */
  history?: number
  /** Track `tmux -CC` control mode for browsers using `bloodterm/tmux.js`. Default `false` (other browsers would show nothing). */
  tmux?: boolean
  /**
   * Size of one character cell in physical screen pixels (`term.cell` multiplied by `devicePixelRatio`).
   * Used to answer program cell-size queries and calculate picture row counts. Unknown by default.
   */
  cell?: { width: number, height: number }
  /** Active browser theme, used to answer program colour queries. Defaults to Blood. */
  theme?: Theme
  /**
   * Called with terminal replies to program queries.
   * Omit this while a browser terminal is attached to the same program, or both will reply.
   */
  onData?: (bytes: Bytes) => void
  /** File path or `file:` URL of `bloodterm.wasm`, if it is not beside `headless.js`. */
  wasm?: string | URL
}

/** A terminal running without a DOM, for keeping a session alive on a server. */
export interface HeadlessTerminal {
  /** Feed program output (string or bytes, split anywhere); processes all bytes before returning. */
  write(output: string | Uint8Array): void
  /** Resize columns and rows, re-wrapping lines. */
  resize(cols: number, rows: number): void
  /** Update `cell` or `theme` (for example when another browser page takes over). Pass `undefined` to restore a default. */
  setOptions(options: Pick<HeadlessOptions, 'cell' | 'theme'>): void
  /** Current grid dimensions in columns and rows. */
  readonly size: Size
  /** Export kept output as plain text; `lines` limits scrollback rows above the screen. */
  text(lines?: number): string
  /**
   * Snapshot the terminal for `restore()` in any bloodterm instance.
   * Send this to a connecting browser, followed by subsequent program output. `lines` limits scrollback rows.
   */
  save(lines?: number): Bytes
  /** Restore a snapshot from `save()`. Throws `TypeError` on invalid input. */
  restore(saved: Uint8Array): void
  /** Free the terminal's memory. */
  close(): void
}

/** Open a terminal without a browser page, in Node, Bun or Deno. */
export function openHeadless(options?: HeadlessOptions): Promise<HeadlessTerminal>
