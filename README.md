# <img src="docs/icon.svg" alt="" width="32" height="32"> bloodterm

[![BloodPkg](https://bloodpkg.org/badge/luiscleto/bloodterm.svg)](https://bloodpkg.org/pkg/luiscleto/bloodterm/)

A touch-first web terminal with its core written in [Blood](https://github.com/anomalyco/blood). Program output goes in; typed bytes come out. It is a component for your page, not an app: it knows nothing about servers or shells.

**Try it, best on a phone: https://cleto.dev/bloodterm/**

Or [change its code in your browser](https://stackblitz.com/github/luiscleto/bloodterm/tree/master/examples/basic?file=main.js) on StackBlitz, best on a computer.

![Three phone screens: the welcome text with a drop of blood, colours and lines, and wide characters with emoji](docs/phone.webp)

## Get started

```sh
npm install bloodterm
```

Without npm, download `bloodterm-0.7.1.tgz` from the [releases](https://github.com/luiscleto/bloodterm/releases) and serve its `web/` folder. Nothing has to be built.

Include `bloodterm/terminal.css` (or `web/terminal.css`), and `bloodterm/fonts.css` (`web/fonts.css`) for Open Mono. Give the container element a height.

```js
import { openTerminal } from 'bloodterm'      // or './web/terminal.js'
import 'bloodterm/terminal.css'
import 'bloodterm/fonts.css'

socket.binaryType = 'arraybuffer'
const term = await openTerminal(element, {
  onData: (bytes) => socket.send(bytes),
  onSize: ({ cols, rows }) => resize(cols, rows),
})
socket.onmessage = (e) => term.write(typeof e.data === 'string' ? e.data : new Uint8Array(e.data))
```

`term.write` accepts a string or a `Uint8Array`. This is an early version. It works in Chrome, Safari and Firefox.

### With React

```jsx
import { Terminal } from 'bloodterm/react.js'
import 'bloodterm/terminal.css'
import 'bloodterm/fonts.css'

<Terminal ref={setTerm} onData={send} style={{ height: 400 }} />
```

Needs React 18+. Every option is a prop, and `ref` (or `onReady`) receives the terminal once open. To change an open-only option below, change `key` to mount a new terminal.

### Moving from xterm.js

```js
import { Terminal, FitAddon } from 'bloodterm/xterm.js'   // replaces '@xterm/xterm' and '@xterm/addon-fit'
import 'bloodterm/terminal.css'
```

Pages using xterm.js's public API usually need only these imports changed. `FitAddon`, `AttachAddon`, `SearchAddon`, `WebLinksAddon` and `SerializeAddon` come from the same file. Unsupported APIs (such as `terminal.parser` and decorations) throw an error naming them; unsupported options warn once and keep going. `await terminal.ready` returns bloodterm's `Terminal` for everything else.

## Features

- **Touch**: native momentum scrolling; long-press selection with handles and a Copy button; tapped links show their address before opening.
- **Typing**: phone keyboards, input methods, dead keys, pastes and Kitty's keyboard protocol.
- **Pinch to resize**: two fingers scale text and re-wrap lines.
- **Reading**: non-blocking search (with linear-time regular expressions), clickable links (including wrapped addresses in boxes, offering both readings when a line break is ambiguous), Kitty, Sixel and iTerm2 pictures, emoji, prompt jumps and screen-reader announcements.
- **Staying put**: output arriving below never shifts what you are reading.
- **tmux**: `tmux -CC` windows become tabs and panes become terminals, one at a time on a phone.
- **Sessions**: save a terminal and resume after a reload, a lost connection or on another device.
- **Themes and ligatures**: Blood's dark theme by default, 42 extra themes, Ghostty theme files and xterm.js themes. `ligatures: true` enables programming ligatures when your font supports them (Open Mono does not).

## Options, themes and control

[`src/options.js`](src/options.js) lists every option and default; [`web/terminal.d.ts`](web/terminal.d.ts) documents every option and method.

Call `term.setOptions(...)` to change options while open, or pass `undefined` to restore a default. Six options are read only on open: `cols`, `rows`, `history`, `painter`, `words` and `wasm`.

- `history`: 10,000 rows by default; 50,000 full rows use ~20 MB at phone width and ~65 MB at 158 columns.
- `onData(bytes, from)`: `'user'` (typing, pastes, mouse) or `'terminal'` (replies to program queries and focus reports).
- `term.write(output, done)`: processes output in short slices shared across all terminals on the page so floods never freeze it, calling `done` once processed. Check `term.waiting` (queued bytes) to throttle fast programs, and do not mutate a `Uint8Array` while `term.waiting > 0`.

```js
import { THEMES } from 'bloodterm/themes.js'
import { fromGhostty, fromXterm } from 'bloodterm/theme.js'

term.setTheme(THEMES['Tokyo Night'])
term.setTheme({ dark: THEMES.Blood, light: THEMES['Blood Light'] })   // follows system scheme
term.setTheme({ base: '#102030', accent: '#ff8800' })                 // rest from default
term.setTheme(fromGhostty(text))
term.setTheme(fromXterm({ background: '#102030', red: '#ff5555' }))   // an xterm.js theme
```

## Sessions and tmux

### Save and restore

`term.save()` snapshots the screen, history and program modes as bytes (without pictures or the selection). Pass them to `term.restore(saved)` in the same terminal or a new one after a reload or reconnect.

### Keep a session on a server

`bloodterm/headless.js` runs the same core without a browser, in Node, Bun or Deno:

```js
import { openHeadless } from 'bloodterm/headless.js'

const kept = await openHeadless({ cols: 80, rows: 24, theme, cell })
program.onData((bytes) => { kept.write(bytes); for (const b of browsers) b.send(bytes) })

// When a browser joins: resize the program and `kept` first, then send the snapshot
browser.send(kept.save())   // page calls term.restore(snapshot), then term.write for later bytes
```

Pass `theme` and `cell` (`term.cell` multiplied by `devicePixelRatio`) so the server answers program queries for colours and cell size like the browser; call `kept.setOptions({ theme, cell })` when another page takes over.

For a ready-to-run browser shell, copy [`examples/server`](examples/server). If you already run [ttyd](https://github.com/tsl0922/ttyd), [`examples/ttyd`](examples/ttyd) is a phone-friendly page for it.

### tmux windows and panes

![tmux with an editor, tests and a log side by side, and the same session on a phone, one pane at a time](docs/tmux.webp)

Import `openTerminal` from `bloodterm/tmux.js` with `bloodterm/tmux.css`. Running `tmux -CC` or `tmux -CC attach` (tmux 3.2+) shows windows as tabs and panes as terminals (one at a time on a phone). Combined with `save()`, a page can rejoin a running session (one page at a time); on a server, pass `tmux: true` to `openHeadless`. Pictures work inside tmux too when the program supports them (`kitten icat --unicode-placeholder`) and tmux has `set -g allow-passthrough on`.

## Serving, sizes and security

### Security

Program output is treated as untrusted:

- Programs cannot read the clipboard unless you supply `readClipboard`.
- Program links are limited to `schemes` (default `http`, `https` and `mailto`); their real address appears on hover and in a confirmation bar before a tap opens them (or before a click, when a broken line has two readings).
- With `bloodterm/tmux.js`, any output can claim to be tmux. The view then sends tmux commands to the program, with at most numbers from the output in them. Without `tmux.js`, tmux control mode is ignored.
- Programs may write to the clipboard unless `programCopies: false`, and show pictures unless `pictures: false`. Stored pictures are capped at 64 MB unpacked (about 16 megapixels).

### Bundlers and headers

- **Vite, webpack and Next.js**: work out of the box.
- **esbuild**: copy `bloodterm.wasm` and `pattern.wasm` beside your output script, and pass `--loader:.woff2=file` for the font.
- **WebAssembly path and MIME type**: if `bloodterm.wasm` is not beside the scripts, pass its URL as `wasm`, and keep `pattern.wasm` beside it. Serve both as `application/wasm`.
- **No `.wasm` hosting** (plugins or single-file pages): import `bloodterm/inline.js` before opening a terminal; it embeds the WebAssembly in JavaScript so no `.wasm` files are fetched.
- **Content Security Policy**: allow `'wasm-unsafe-eval'` in `script-src`.
- **WebGPU**: requires `https` or `localhost`. Elsewhere bloodterm uses page text, where very fast swipes can briefly show a blank band.
- **Faster first open**: when serving `web/` directly, call `preload()` from `bloodterm/preload.js` (`web/preload.js`) early so script and WebAssembly load in parallel. Set `Cache-Control` so browsers keep them.
- **Safari**: refuses a module script that once failed to load until the page reloads. Offer a reload, or serve `web/` under a second address.

### Download sizes (compressed)

- `bloodterm.wasm`: 318 KB gzip (260 KB Brotli)
- `terminal.js`, `terminal.css` and `fonts.css`: 34 KB gzip
- `pattern.wasm`: 224 KB gzip (179 KB Brotli), loaded only on the first regular-expression search
- `inline.js`: 323 KB gzip (replaces `bloodterm.wasm`; `inline-pattern.js` adds 227 KB gzip on demand)
- `themes.js`: 4 KB gzip · `xterm.js`: 8 KB gzip · `tmux.js` and `tmux.css`: 11 KB gzip
- Open Mono font: 84 KB for Latin (regular, bold and italic); other ranges load only when needed

## Use the core in a Blood program

The core has no browser code: output goes in; text, colours, links and selection come out. Needs Blood 0.0.25.

```sh
blood pkg add github:luiscleto/bloodterm@v0.7.1 --path term --name bloodterm
```

```blood
let t = bloodterm.Term.new(80, 24, 1000)   // columns, rows, rows kept above the screen
t.write("hello \x1b[1mBlood\x1b[0m")
let text = std.bytes.Bytes.new()
t.push_line(0, mut text)                   // "hello Blood"
```

## What is in Blood?

The core is Blood's terminal engine (`vt`) plus about 3,900 lines of Blood for rows, keys, selection, links, search, pictures, tmux parsing, saving and regular-expression matching. Much of the page side is JavaScript (about 4,100 lines) for touch, phone keyboards, WebGPU and DOM rendering, tmux tabs, the xterm.js adapter and browser APIs. More may move to Blood over time. AI helped write this project.

For architecture, running the demo, building and tests, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Comparison with other terminals

What each says about itself, as of December 2026:

| | Engine | Draws with | Notes |
|---|---|---|---|
| [xterm.js](https://github.com/xtermjs/xterm.js) | JavaScript | page text or WebGL | Used by VS Code, with many add-ons. Choose this if you need something proven. |
| [ghostty-web](https://github.com/coder/ghostty-web) | Ghostty's | canvas | Aims for the xterm.js interface. |
| [wterm](https://github.com/vercel-labs/wterm) | Zig (88 KB) or Ghostty's | page text or WebGL | Browser selection and search work on the rows in the page. |
| [restty](https://github.com/wiedymi/restty) | Ghostty's | WebGPU or WebGL | Shapes text so letters join, and supports shaders. |
| bloodterm | Blood's | WebGPU or page text | Built for touch first. |

## Limitations

- Animated GIFs sent as iTerm2 pictures show their first frame only.
- Regular expressions have no lookahead, lookbehind or back references.
- Arabic and Hebrew words are drawn whole and right to left, but words still run left to right (as in kitty). Selecting part of a right-to-left word can highlight different letters than those under your finger. Set `joinLetters: false` for programs that reorder right-to-left text themselves.

## Licence

MIT. The engine, regular-expression library, themes and default look are from Blood (MIT, © 2026 Anomaly), Unicode tables are under the Unicode License V3, the font is Open Mono (SIL Open Font License), and [Pele](https://pele.run) draws the diagrams. See [NOTICE.md](NOTICE.md).
