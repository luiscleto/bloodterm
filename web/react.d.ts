import type { CSSProperties, ForwardRefExoticComponent, RefAttributes } from 'react'
import type { Options, Terminal as OpenTerminal } from './terminal.js'

/**
 * The options of `openTerminal`, and how the element looks. Changed options reach the open terminal, and
 * handlers may be new at every render. Only `cols`, `rows`, `history`, `painter`, `words` and
 * `wasm` are read once: to change one of these, give the component another `key`, which opens a new terminal.
 */
export interface TerminalProps extends Options {
  className?: string
  /** Give it a height, here or with `className`. */
  style?: CSSProperties
  /** Called with each terminal that opened. `ref` has it by then. */
  onReady?: (terminal: OpenTerminal) => void
}

/** A terminal in a `<div>`. `ref` gives it once it is open, and null before and after. If it can't open, the nearest error boundary gets the error. */
export const Terminal: ForwardRefExoticComponent<TerminalProps & RefAttributes<OpenTerminal>>
