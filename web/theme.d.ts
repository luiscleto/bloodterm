import type { Color, Theme, ThemePair } from './terminal.js'

/** The default Blood theme. */
export const BLOOD: Theme

/** Resolve a theme (or pick the dark/light side of a `ThemePair`) with all defaults filled in and every colour as a 24-bit number. `dark` defaults to `true`. */
export function themeOf(theme?: Theme | ThemePair, dark?: boolean): Required<Theme>

/** Parse a Ghostty theme file into a complete bloodterm theme. `name` defaults to `'Imported'`. */
export function fromGhostty(text: string, name?: string): Required<Theme>

/** Convert an xterm.js theme (CSS colours such as `background` and `brightRed`) into a bloodterm `Theme`. Outside a browser it takes only `#rgb` and `#rrggbb`. Returns `undefined` if no valid colours are set. */
export function fromXterm(theme?: { [color: string]: unknown }): Theme | undefined

/** Format a `Color` as a CSS hex string (e.g. `'#dc1f3a'`), or return a string colour unchanged. */
export function css(color: Color): string
