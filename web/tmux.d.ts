import type { Options, Terminal } from './terminal.js'

/**
 * Drop-in replacement for `openTerminal()` in `terminal.js` with tmux control-mode support (`tmux -CC`, tmux 3.2+).
 * When a program enters control mode, tmux windows appear as tabs and panes as separate terminals until tmux ends or detaches;
 * calls on the returned `Terminal` forward to the active pane. Requires `bloodterm/tmux.css`.
 */
export function openTerminal(element: HTMLElement, options?: Options): Promise<Terminal>
