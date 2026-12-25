import type { Color, Theme, ThemePair } from './terminal.js'
export const BLOOD: Theme
/** A theme complete and with colours as numbers. Of a pair, the one for these surroundings. */
export function themeOf(theme?: Theme | ThemePair, dark?: boolean): Required<Theme>
/** Reads a theme file of Ghostty. */
export function fromGhostty(text: string, name?: string): Required<Theme>
/** A colour as CSS. */
export function css(color: Color): string
