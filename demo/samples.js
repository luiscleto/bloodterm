// What the demo shows. Each sample gets the terminal and returns { input, size, tick, stop }.
// All of it is made here from fixed rules, except "A real Neovim session", which was recorded.
const words = 'request cache worker queue index parser socket buffer render layout commit thread signal vector module packet stream header schema cursor'.split(' ')
const random = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647
const levels = ['\x1b[32mINFO \x1b[0m', '\x1b[36mDEBUG\x1b[0m', '\x1b[33mWARN \x1b[0m', '\x1b[1;31mERROR\x1b[0m']

export const logLine = (n, r) => {
  const t = new Date(Date.UTC(2026, 0, 1) + n * 137).toISOString().slice(11, 23), w = () => words[Math.floor(r() * words.length)]
  const level = r(), kind = level < 0.7 ? 0 : level < 0.9 ? 1 : level < 0.97 ? 2 : 3
  return `\x1b[2m${t}\x1b[0m ${levels[kind]} \x1b[34m${w()}.${w()}\x1b[0m #${n} ${w()} ${w()} took ${(r() * 90).toFixed(1)} ms${r() < 0.08 ? ` (see https://example.com/${w()}/${n}?by=${w()})` : ''}${kind === 3 ? ` \x1b[31mlost ${w()} after ${Math.ceil(r() * 9)} tries: ${w()} ${w()} ${w()} ${w()} ${w()}\x1b[0m` : ''}\r\n`
}
export const log = (count, from = 0, seed = 7) => { const r = random(seed + from); let s = ''; for (let i = from; i < from + count; i++) s += logLine(i, r); return s }

// A full screen of changing numbers and bars, as process monitors draw it.
export const busyFrame = (n, cols, rows) => {
  const r = random(n % 997 + 1)
  let s = `\x1b[?2026h\x1b[H\x1b[1;37;44m busy ${String(n).padStart(6)} ${' '.repeat(Math.max(0, cols - 13))}\x1b[0m`
  for (let i = 0; i < Math.min(8, rows - 3); i++) {
    const w = Math.max(4, cols - 14), full = Math.round((Math.sin(n / 9 + i) * 0.4 + 0.5) * w)
    s += `\x1b[${i + 2};1H\x1b[1;36m${String(i).padStart(3)} \x1b[0m[\x1b[32m${'█'.repeat(Math.min(full, w >> 1))}\x1b[33m${'█'.repeat(Math.max(0, full - (w >> 1)))}\x1b[90m${'░'.repeat(w - full)}\x1b[0m] ${String(Math.round(full / w * 100)).padStart(3)}%`
  }
  for (let y = 10; y <= rows; y++) {
    const cpu = r() * 100, name = `${words[Math.floor(r() * words.length)]}-${Math.floor(r() * 99)}`
    const line = `${String(1000 + Math.floor(r() * 9000)).padStart(6)} ${name.padEnd(12)} ${cpu.toFixed(1).padStart(5)} ${(r() * 30).toFixed(1).padStart(5)} ${'▁▂▃▄▅▆▇█'.charAt(cpu / 12.6).repeat(3)} /usr/bin/${name} --${words[y % words.length]}`
    s += `\x1b[${y};1H\x1b[${y % 2 ? '0' : '48;5;235'};38;5;${Math.floor(cpu / 100 * 5) * 36 + 46}m${line.slice(0, cols).padEnd(cols)}\x1b[0m`
  }
  return s + '\x1b[?2026l'
}

const colours = () => {
  let s = ''
  for (let i = 0; i < 16; i++) s += `\x1b[48;5;${i}m ${String(i).padStart(2)} \x1b[0m${i % 8 === 7 ? '\r\n' : ''}`
  s += '\r\n'
  for (let g = 0; g < 6; g++) { for (let b = 0; b < 36; b++) s += `\x1b[48;5;${16 + g * 36 + b}m \x1b[0m`; s += '\r\n' }
  for (let i = 0; i < 24; i++) s += `\x1b[48;5;${232 + i}m \x1b[0m`
  s += '\r\n\r\n'
  for (let y = 0; y < 4; y++) { for (let x = 0; x < 38; x++) s += `\x1b[48;2;${x * 6};${y * 60};${255 - x * 6}m\x1b[38;2;${255 - x * 6};255;${x * 6}m▀`; s += '\x1b[0m\r\n' }
  s += '\r\n\x1b[1mbold\x1b[0m \x1b[2mdim\x1b[0m \x1b[3mitalic\x1b[0m \x1b[1;3mboth\x1b[0m \x1b[7mreverse\x1b[0m \x1b[9mstruck\x1b[0m \x1b[53mover\x1b[0m\r\n'
  s += '\x1b[4msingle\x1b[0m \x1b[21mdouble\x1b[0m \x1b[4:3;58;5;203mcurly\x1b[0m \x1b[4:4mdotted\x1b[0m \x1b[4:5mdashed\x1b[0m\r\n\r\n'
  s += '┌──────────┬─────┐\r\n│ \x1b[32mlines\x1b[0m    │  ok │\r\n├──────────┼─────┤\r\n│ ╔══╗ ╭─╮ │ ░▒▓ │\r\n│ ╚══╝ ╰─╯ │ ▖▚▟ │\r\n└──────────┴─────┘\r\n'
  return s
}
const wide = () => `日本語の端末 と 半角ｶﾅ\r\n中文終端機：你好，世界！\r\n한국어 터미널 안녕하세요\r\n|12345678901234567890|\r\n|漢字漢字漢字漢字漢字|  ← same width\r\n\r\nEmoji: 👍 👍🏽 🎉 ❤️ 🇵🇹 👩‍💻 👨‍👩‍👧 1️⃣\r\n|👍👍👍👍👍👍👍👍👍👍|  ← same width\r\n\r\nAccents: é (one) é (two) ñ ü ç ő ł ß\r\nαβγδε жзийк עברית العربية हिन्दी ไทย\r\nSymbols: → ⇒ ✓ ✗ ● ★ … “quotes” €£¥\r\n\r\n${'混ぜた text と emoji 🎈 wraps at the edge 折り返し '.repeat(4)}\r\n`

// A pager: it has the whole screen, and scrolls by arrow keys, as `less` and many others do.
const pager = (term) => {
  const lines = Array.from({ length: 400 }, (_, i) => `${String(i + 1).padStart(4)}  ${words[i % 20]} ${words[(i * 7) % 20]} ${words[(i * 3) % 20]}${i % 10 ? '' : `  \x1b[1;33m== part ${i / 10 + 1} ==\x1b[0m`}`)
  let top = 0
  const draw = () => {
    const { cols, rows } = term.size
    let s = '\x1b[?2026h\x1b[H'
    for (let y = 0; y < rows - 1; y++) s += `${lines[top + y] ?? '~'}\x1b[K\r\n`
    term.write(`${s}\x1b[7m${` line ${top + 1} of ${lines.length}: swipe, wheel or arrow keys `.slice(0, cols)}\x1b[0m\x1b[K\x1b[?2026l`)
  }
  term.write('\x1b[?1049h\x1b[?1007h\x1b[?25l')
  draw()
  return {
    size: draw,
    input(text) {
      const go = (text.match(/\x1b\[B|\x1bOB|j/g)?.length ?? 0) - (text.match(/\x1b\[A|\x1bOA|k/g)?.length ?? 0)
      const next = Math.max(0, Math.min(lines.length - 1, top + go))
      if (next !== top) { top = next; draw() }
    },
  }
}

// A line to type on. It repeats what it gets, and shows which bytes those were.
const line = (term) => {
  let text = ''
  const prompt = '\x1b[1;32mtype\x1b[0m \x1b[34m›\x1b[0m '
  term.write(`Try dead keys, 日本語, 中文, emoji, paste and Backspace. Enter shows the bytes.\r\n\x1b[?2004h${prompt}`)
  const split = new Intl.Segmenter()
  return {
    input(data) {
      for (const part of data.match(/\x1b\[200~[^]*?\x1b\[201~|\x1b\[[0-9;]*[A-Za-z~]|\x1bO.|\x1b.|[\x00-\x1f\x7f]|[^\x00-\x1f\x7f]+/gu) ?? []) {
        if (part === '\r') {
          const bytes = [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, '0')).join(' ')
          term.write(`\r\n\x1b[2m${bytes || '(nothing)'}\x1b[0m\r\n${prompt}`); text = ''
        } else if (part === '\x7f') text = [...split.segment(text)].slice(0, -1).map((s) => s.segment).join('')
        else if (part.startsWith('\x1b[200~')) text += part.slice(6, -6).replace(/\r/g, ' ')
        else if (part < ' ' || part[0] === '\x1b') { term.write(`\r\x1b[K\x1b[33mkey ${JSON.stringify(part).slice(1, -1)}\x1b[0m\r\n`) }
        else text += part
        if (part !== '\r') term.write(`\r\x1b[J${prompt}${text}`)
      }
    },
  }
}

const recorded = async (term) => {
  const { cols, rows, steps } = await (await fetch(new URL('nvim.json', import.meta.url))).json()
  let stopped = false
  // It was recorded at this size, so it is shown at this size, whatever fits.
  term.setOptions({ autofit: false })
  term.resize(cols, rows)
  void (async () => {
    while (!stopped) {
      term.write('\x1bc')
      for (const [wait, data] of steps) {
        await new Promise((r) => setTimeout(r, wait))
        if (stopped) return
        term.write(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))
      }
      await new Promise((r) => setTimeout(r, 2500))
    }
  })()
  return { cols, rows, stop() { stopped = true; term.setOptions({ autofit: true }) } }
}

const base64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s) }
// Sends a picture in the Kitty protocol, in parts of 4096 characters.
const kitty = (keys, bytes) => {
  const text = base64(bytes), parts = text.match(/.{1,4096}/g)
  return parts.map((p, i) => `\x1b_G${i ? '' : `${keys},`}m=${i < parts.length - 1 ? 1 : 0};${p}\x1b\\`).join('')
}
const paintDots = (w, h, dot) => { const b = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.set(dot(x / w, y / h), (y * w + x) * 4); return b }
const sunset = (x, y) => { const d = Math.hypot(x - 0.5, (y - 0.62) * 0.6); return y > 0.62 ? [20 + 60 * Math.abs(Math.sin(y * 90 + x * 6)), 30, 70, 255] : d < 0.13 ? [255, 214, 120, 255] : [255 - y * 60, 90 + y * 130, 110 - y * 40, 255] }
const pictures = () => {
  let s = 'Kitty protocol, 12 by 6 cells:\r\n' + kitty('a=T,f=32,s=192,v=128,c=12,r=6,i=1,q=2', paintDots(192, 128, sunset)) + '\r\n\r\n'
  s += 'Below the text:\r\n\x1b7' + kitty('a=T,f=32,s=64,v=32,c=24,r=2,z=-1,C=1,i=2,q=2', paintDots(64, 32, (x) => [30, 60 + x * 80, 140, 255])) + '\x1b8text on a picture\r\nand a second row\r\n\r\n'
  s += 'Moving: ' + kitty('a=T,f=32,s=32,v=32,c=4,r=2,C=1,i=3,q=2', paintDots(32, 32, (x, y) => (x < 0.5) === (y < 0.5) ? [240, 90, 90, 255] : [40, 40, 60, 255]))
  s += kitty('a=f,f=32,s=32,v=32,i=3,z=400,q=2', paintDots(32, 32, (x, y) => (x < 0.5) !== (y < 0.5) ? [90, 200, 120, 255] : [40, 40, 60, 255])) + '\x1b_Ga=a,i=3,r=1,z=400,q=2\x1b\\\x1b_Ga=a,i=3,s=3,v=1,q=2\x1b\\\r\n\r\n\r\n'
  s += 'Sixel: \x1bPq#0;2;90;40;20#1;2;20;60;90' + Array.from({ length: 6 }, (_, i) => `#${i % 2}!120~`).join('-') + '\x1b\\\r\n'
  s += 'Placeholders, as tmux uses:\r\n' + kitty('a=T,U=1,f=32,s=64,v=64,c=8,r=4,i=5,q=2', paintDots(64, 64, sunset))
  for (const row of ['\u0305', '\u030d', '\u030e', '\u0310']) s += `\x1b[38;5;5m\u{10eeee}${row}\u0305${'\u{10eeee}'.repeat(7)}\x1b[0m\r\n`
  return s
}
// What shells and programs tell a terminal beside text.
const extras = (term) => {
  const link = (uri, text) => `\x1b]8;;${uri}\x1b\\${text}\x1b]8;;\x1b\\`
  term.write(`${link('https://example.com/marked', 'A marked link')} and a written one: (https://example.com/a_(b)?c=d).\r\nBarely readable: \x1b[38;5;236;48;5;234m dark on dark \x1b[0m\r\n\r\n`)
  for (const [cmd, out, code] of [['ls', 'notes.txt  src/main.js:12:3', 0], ['make', 'src/main.js:12:3: error: this is only a demo', 2], ['true', '', 0]])
    term.write(`\x1b]133;A\x07\x1b[1;32m$\x1b[0m \x1b]133;B\x07${cmd}\r\n\x1b]133;C\x07${out && `${out}\r\n`}\x1b]133;D;${code}\x07`)
  term.write('\x1b]133;A\x07\x1b[1;32m$\x1b[0m \x1b]9;4;1;40\x07\x1b]777;notify;Demo;A program sent this.\x07')
  return {}
}

// The drop of Blood's logo as half blocks: two dots a character.
const dropArt = (ground, tall) => {
  const wide = Math.round(tall * 0.76), g = [ground >> 16, ground >> 8 & 255, ground & 255], rows = []
  const dot = (x, y) => {
    // In the logo's own measures: the tip is at 0, the round part's middle at 283, its radius 158.
    const u = ((x + 0.5) / wide - 0.5) * 330, v = (y + 0.5) / tall * 452 - 6
    const edge = v < 203 ? 17 + (v - 0) * 0.587 : Math.sqrt(Math.max(0, 158 ** 2 - (v - 283) ** 2)), inside = Math.min(1, Math.max(0, (edge - Math.abs(u)) / 13 + 0.5)) * (v > -2 && v < 441 ? 1 : 0)
    if (!inside) return null
    const far = Math.min(1, Math.hypot(u - 18, (v - 300) * 0.8) / 175), shine = Math.exp(-(((u + 78 + (v - 250) * -0.1) / 20) ** 2) - ((v - 262) / 62) ** 2) * 0.75, rim = Math.max(0, 1 - (edge - Math.abs(u)) / 26) * 0.32
    const bright = [255, 74, 88], deep = [150, 12, 36]
    return bright.map((c, i) => {
      const s = (c + (deep[i] - c) * far) * (1 - rim), lit = s + (255 - s) * shine
      return Math.round(g[i] + (lit - g[i]) * inside)
    })
  }
  for (let y = 0; y < tall; y += 2) {
    let s = ''
    for (let x = 0; x < wide; x++) {
      const a = dot(x, y), b = dot(x, y + 1)
      s += a && b ? `\x1b[38;2;${a.join(';')};48;2;${b.join(';')}m▀\x1b[0m` : a ? `\x1b[38;2;${a.join(';')}m▀\x1b[0m` : b ? `\x1b[38;2;${b.join(';')}m▄\x1b[0m` : ' '
    }
    rows.push(s)
  }
  return { rows, wide }
}
const PROMPT = '\x1b]133;A\x07\x1b[1;31m›\x1b[0m \x1b]133;B\x07'
const welcome = (term, painter) => {
  const { rows, wide } = dropArt(term.theme.base, 26), { cols } = term.size
  const fact = (k, v) => `\x1b[90m${k.padEnd(8)}\x1b[0m${v}`
  const swatches = (from) => Array.from({ length: 8 }, (_, i) => `\x1b[${from + i}m██\x1b[0m`).join('')
  const facts = ['', '\x1b[1mbloodterm\x1b[0m', '\x1b[31m─────────\x1b[0m', fact('engine', 'vt, in Blood'), fact('drawing', painter === 'gpu' ? 'WebGPU' : 'page text'), fact('size', `${cols} × ${term.size.rows}`), fact('theme', term.theme.name ?? 'own'), fact('history', '10,000 rows'), '', swatches(30), swatches(90)]
  let s = '\r\n'
  rows.forEach((r, i) => { s += ` ${r}\x1b[${wide + 4}G${facts[i] ?? ''}\r\n` })
  s += '\r\n'
  const run = (cmd, out, code) => { s += `${PROMPT}${cmd}\r\n\x1b]133;C\x07${out}\x1b]133;D;${code}\x07` }
  run('\x1b[1mblood\x1b[0m test term', '\x1b[32mok\x1b[0m  27 passed \x1b[90min 1.2 s\x1b[0m\r\n', 0)
  run('\x1b[1mblood\x1b[0m check', '\x1b[31;1merror\x1b[0m\x1b[1m: use of moved value `link`\x1b[0m\r\n  \x1b[34m-->\x1b[0m \x1b[4mterm/links.blood:21:63\x1b[0m\r\n', 1)
  s += PROMPT
  term.write(s)
  let text = ''
  return { input(data) {
    for (const c of data) {
      if (c === '\r') { term.write(`\r\n\x1b]133;C\x07${text ? '\x1b[90mThis prompt only plays along.\x1b[0m\r\n' : ''}\x1b]133;D;0\x07${PROMPT}`); text = '' } else if (c === '\x7f') { if (text) { text = text.slice(0, -1); term.write('\b \b') } } else if (c === '\x07') term.write(c)
      else if (c >= ' ') { text += c; term.write(c) }
    }
  } }
}

export const SAMPLES = {
  welcome: ['Welcome', (term) => welcome(term, term.painter)],
  log: ['Long log', (term) => { term.write(log(9990)); return {} }],
  busy: ['Busy program', (term) => {
    term.write('\x1b[?1049h\x1b[?25l')
    let n = 0
    const draw = () => { const { cols, rows } = term.size; term.write(busyFrame(n++, cols, rows)) }
    draw()
    return { tick: draw, size: draw }
  }],
  colours: ['Colours, lines', (term) => { term.write(colours()); return {} }],
  wide: ['Wide characters', (term) => { term.write(wide()); return {} }],
  pager: ['Pager', pager],
  line: ['Typing', line],
  pictures: ['Pictures', (term) => { term.write(pictures()); return {} }],
  extras: ['Links, prompts', extras],
  nvim: ['Neovim', recorded],
}
