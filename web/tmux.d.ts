import type { Options, Terminal } from './terminal.js'
/**
 * As `openTerminal` of terminal.js. When a program enters tmux's control mode (`tmux -CC`), tmux's windows become
 * tabs and its panes terminals, until tmux ends or detaches. What the page calls on the terminal meanwhile goes to
 * the pane in front. Needs tmux.css.
 */
export function openTerminal(element: HTMLElement, options?: Options): Promise<Terminal>
