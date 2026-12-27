// Colours. A theme is an object of colours, as numbers or '#rrggbb':
//   ink, base          text and background
//   cursor, cursorText
//   pick, pickStrength the selection, laid over with this strength (0 to 1)
//   match              found text
//   link, accent       links, and everything the terminal adds itself: handles, bars, progress
//   ansi               the sixteen colours of programs
//   backdrop           optional: any CSS background, shown behind the text
//   isDark             whether it is one for dark surroundings
// What is left out comes from the default theme. A pair of themes { dark, light } follows the system.

export const number = (c) => typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16)
export const css = (c) => typeof c === 'number' ? `#${(c & 0xffffff).toString(16).padStart(6, '0')}` : c

// Blood's website and icon: warm white on near-black, one red, and a little of it in the dark.
export const BLOOD = {
  name: 'Blood', isDark: true, ink: 0xe6e3dd, base: 0x0a0909, cursor: 0xff4057, cursorText: 0x0a0909, pick: 0xdc1f3a, pickStrength: 0.36, match: 0xe0a92e,
  link: 0xff8a96, accent: 0xdc1f3a,
  ansi: [0x2a2627, 0xff4d61, 0x8fce9f, 0xedc478, 0x8ab0ea, 0xd795cb, 0x8bcbd0, 0xc9c5bf, 0x7f7876, 0xff8590, 0xaae2b8, 0xfada99, 0xaac8fa, 0xe8b2de, 0xabe2e6, 0xf6f3ee],
  backdrop: 'radial-gradient(110% 80% at 100% 0%, #dc1f3a2e, #dc1f3a0d 42%, transparent 70%), linear-gradient(#12090b, #0a0909 60%)',
}

// Any theme, complete and with colours as numbers. Takes a theme or a pair.
export function themeOf(t, dark = true) {
  if (t !== undefined && (typeof t !== 'object' || !t)) throw new TypeError('a theme is an object of colours')
  if (t?.dark) return themeOf(dark ? t.dark : t.light, dark)
  // A theme of its own colours gets no red glow behind them.
  const all = { ...BLOOD, ...(t && t !== BLOOD && { backdrop: '' }), ...t }
  if (t && !('accent' in t) && t !== BLOOD) all.accent = t.link ?? t.cursor ?? BLOOD.accent
  if (t && !('cursorText' in t)) all.cursorText = all.base
  for (const k of ['ink', 'base', 'cursor', 'cursorText', 'pick', 'match', 'link', 'accent']) all[k] = number(all[k])
  all.ansi = all.ansi.map(number)
  return all
}

// Reads a theme file of Ghostty: `background = 0a0909`, `palette = 1=#ff4d61` and so on.
export function fromGhostty(text, name = 'Imported') {
  const t = { name, ansi: [...BLOOD.ansi], pickStrength: 1 }, keys = { background: 'base', foreground: 'ink', 'cursor-color': 'cursor', 'cursor-text': 'cursorText', 'selection-background': 'pick' }
  for (const line of text.split('\n')) {
    const [, key, value] = line.match(/^\s*([a-z-]+)\s*=\s*(.+?)\s*$/) ?? []
    const entry = key === 'palette' && value.match(/^(\d+)\s*=\s*#?([0-9a-f]{6})$/i)
    if (entry && Number(entry[1]) < 16) t.ansi[Number(entry[1])] = parseInt(entry[2], 16)
    else if (keys[key] && /^#?[0-9a-f]{6}$/i.test(value)) t[keys[key]] = number(value)
  }
  t.accent = t.link = t.ansi[4]
  t.isDark = (((t.base ?? 0) >> 8) & 255) < 128
  return themeOf(t)
}

// Hands a complete theme to the page's side, as the variables that terminal.css uses.
export function applyTheme(frame, t) {
  const colors = { ink: t.ink, base: t.base, cursor: t.cursor, 'cursor-text': t.cursorText, match: t.match, link: t.link, accent: t.accent }
  for (const [name, c] of Object.entries(colors)) frame.style.setProperty(`--bt-${name}`, css(c))
  frame.style.setProperty('--bt-pick', `${css(t.pick)}${Math.round(t.pickStrength * 255).toString(16).padStart(2, '0')}`)
  frame.classList.toggle('light', !t.isDark)
}
