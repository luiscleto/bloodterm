import type { Size } from './terminal.js'

export interface HeadlessOptions {
  /** Columns; 80 by default. */
  cols?: number
  /** Rows; 24 by default. */
  rows?: number
  /** Rows kept above the screen; 10000 by default. */
  history?: number
  /**
   * The terminal's answers to the program's questions. Leave it out while a browser shows the same
   * program: that one answers too.
   */
  onData?: (bytes: Uint8Array) => void
  /** Path or file: address of bloodterm.wasm, if it isn't beside headless.js. */
  wasm?: string | URL
}

export interface HeadlessTerminal {
  /** Takes program output (string or bytes, split anywhere), and has worked through it on return. */
  write(output: string | Uint8Array): void
  /** Sets columns and rows; lines wrap anew. */
  resize(cols: number, rows: number): void
  /** Current columns and rows. */
  readonly size: Size
  /** All kept output as plain text; `lines` limits the rows above the screen. */
  text(lines?: number): string
  /**
   * The whole terminal, for `restore` of any bloodterm. Send it to a browser that joins, then the program's
   * output from there on. `lines` limits the rows above the screen.
   */
  save(lines?: number): Uint8Array
  /** Goes on from what `save` gave, after the server started anew for example. Throws if it is anything else. */
  restore(saved: Uint8Array): void
  /** Frees its memory. */
  close(): void
}

/** Opens a terminal without a page, in Node, Bun or Deno. */
export function openHeadless(options?: HeadlessOptions): Promise<HeadlessTerminal>
