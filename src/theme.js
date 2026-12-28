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

export const number = (c) => typeof c === 'number' ? c : parseInt(String(c).replace('#', '').replace(/^...$/, (s) => s.replace(/./g, '$&$&')), 16)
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

const COLORS = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite']
// Any CSS colour as { value, strength }: 24 bits and alpha. Null if it is empty or none. Outside a browser only #rgb and #rrggbb.
let brush
const color = (c) => {
  if (!c) return null
  if (/^#([\da-f]{3}){1,2}$/i.test(c)) return { value: number(c), strength: 1 }
  brush ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
  const [a, b] = ['#000', '#fff'].map((start) => { brush.fillStyle = start; brush.fillStyle = c; return brush.fillStyle })
  if (a !== b) return null
  if (a[0] === '#') return { value: number(a), strength: 1 }
  const seen = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(a)
  if (seen) return { value: seen[1] << 16 | seen[2] << 8 | seen[3], strength: +seen[4] }
  // In another colour space: what it looks like.
  brush.clearRect(0, 0, 1, 1)
  brush.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = brush.getImageData(0, 0, 1, 1).data
  return { value: red << 16 | green << 8 | blue, strength: alpha / 255 }
}
// Takes a theme of xterm.js: `{ background: '#0a0909', brightRed: 'tomato' }` and so on. Without any colour it is undefined.
export function fromXterm(theme) {
  const t = {}, set = (to, from) => { const c = color(theme?.[from]); if (c) t[to] = c.value; return c }
  for (const [to, from] of [['ink', 'foreground'], ['base', 'background'], ['cursor', 'cursor'], ['cursorText', 'cursorAccent']]) set(to, from)
  const pick = set('pick', 'selectionBackground')
  if (pick) t.pickStrength = pick.strength
  const ansi = COLORS.map((name) => color(theme?.[name])?.value)
  if (ansi.some((c) => c !== undefined)) t.ansi = ansi.map((c, i) => c ?? BLOOD.ansi[i])
  if (!Object.keys(t).length) return undefined
  const { base = BLOOD.base } = t
  t.isDark = (base >> 16) * 0.3 + (base >> 8 & 255) * 0.59 + (base & 255) * 0.11 < 128
  return t
}

// The selection where it lies over the text and not under it. It looks the same on the background, and is
// clear enough for the text to show through, but not so clear that it can't be seen on cells of other colours.
const SEEN = 0.4
const glass = ({ base, pick, pickStrength }) => {
  const parts = (c) => [c >> 16, c >> 8 & 255, c & 255], from = parts(base), to = parts(pick).map((c, i) => from[i] + (c - from[i]) * pickStrength)
  const a = Math.max(0.004, Math.min(SEEN, pickStrength), ...to.map((c, i) => c < from[i] ? 1 - c / from[i] : c > from[i] ? (c - from[i]) / (255 - from[i]) : 0))
  return `rgb(${to.map((c, i) => Math.round(Math.min(255, Math.max(0, (c - from[i] * (1 - a)) / a)))).join(' ')} / ${a.toFixed(3)})`
}

// Hands a complete theme to the page's side, as the variables that terminal.css uses.
export function applyTheme(frame, t) {
  const colors = { ink: t.ink, base: t.base, cursor: t.cursor, 'cursor-text': t.cursorText, match: t.match, link: t.link, accent: t.accent }
  for (const [name, c] of Object.entries(colors)) frame.style.setProperty(`--bt-${name}`, css(c))
  frame.style.setProperty('--bt-pick', glass(t))
  frame.classList.toggle('light', !t.isDark)
}
