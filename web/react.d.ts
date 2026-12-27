import type { CSSProperties, ForwardRefExoticComponent, RefAttributes } from 'react'
import type { Options, Terminal as OpenTerminal } from './terminal.js'

/**
 * Props for `<Terminal>`: all `openTerminal()` options plus container styling.
 * Updated options and handlers apply to the open terminal without reopening it.
 * Six options (`cols`, `rows`, `history`, `painter`, `words`, `wasm`) are read once: change `key` to open a new terminal with different values.
 */
export interface TerminalProps extends Options {
  /** CSS class for the container `<div>`. */
  className?: string
  /** Inline styles for the container `<div>`. Give it a height here or via `className`. */
  style?: CSSProperties
  /** Called each time a terminal finishes opening (`ref` is already populated). */
  onReady?: (terminal: OpenTerminal) => void
}

/** React 18+ terminal component mounted in a `<div>`. `ref` holds the open `Terminal` (or `null` before mount and after unmount). Open failures propagate to the nearest error boundary. */
export const Terminal: ForwardRefExoticComponent<TerminalProps & RefAttributes<OpenTerminal>>
