# bloodterm

A touch-first web terminal with its core written in [Blood](https://github.com/anomalyco/blood). Output goes in, typed bytes come out. It is a component for your page, not an app: it knows nothing about servers or shells.

**Try it, best on a phone: https://cleto.dev/bloodterm/**

![Three phone screens: the welcome text with a drop of blood, colours and lines, and wide characters with emoji](docs/phone.webp)

## Get started

```sh
npm install bloodterm
```

Without npm, download `bloodterm-0.4.1.tgz` from the [release](https://github.com/luiscleto/bloodterm/releases) and serve its `web/` folder. Nothing has to be built.

Include `bloodterm/terminal.css` (or `web/terminal.css`), and `bloodterm/fonts.css` (`web/fonts.css`) if you want Blood's Open Mono font. Give the container element a height.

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

`term.write` accepts a string or a `Uint8Array`. This is an early version; it works in Chrome, Safari and Firefox.

### With React

```jsx
import { Terminal } from 'bloodterm/react.js'
import 'bloodterm/terminal.css'
import 'bloodterm/fonts.css'

<Terminal ref={setTerm} onData={send} style={{ height: 400 }} />
```

Needs React 18 or newer. Every option is a prop, and `ref` receives the terminal once it opens (or use `onReady`). To change one of the six fixed options listed below, change `key` so React opens a new terminal.

### Coming from xterm.js

```js
import { Terminal, FitAddon } from 'bloodterm/xterm.js'   // in place of '@xterm/xterm' and '@xterm/addon-fit'
import 'bloodterm/terminal.css'
```

Pages that use xterm.js's public interface in the usual way need only these lines changed. The add-ons for fitting, sockets, search, links and saving come from the same file. What isn't covered, such as `terminal.parser` and decorations, throws an error that names it; an option that isn't covered only warns. `await terminal.ready` gives you bloodterm's own terminal for everything else.

## Features

- **Touch**: native scrolling that glides like the rest of the device; long-press selection with handles and a Copy button; tapped links show their address before opening.
- **Typing**: phone keyboards, input methods, dead keys, pastes, and Kitty's keyboard protocol.
- **Pinch to resize**: two fingers scale the text and re-wrap lines.
- **Reading**: search (including regular expressions), clickable links (including long addresses wrapped across lines or inside boxes), Kitty, Sixel and iTerm2 pictures, emoji, prompt jumps, and screen-reader announcements.
- **Staying put**: output arriving below never shifts the text you are reading.
- **tmux**: `tmux -CC` windows become tabs and panes become terminals, one at a time on a phone.
- **Sessions**: save a terminal and go on after a reload, a lost connection or on another device.
- **Themes and ligatures**: Blood's dark look by default, 42 extra themes, and Ghostty theme files. `ligatures: true` joins programming ligatures when your font has them (Open Mono has none).

## Options, themes and control

[`src/options.js`](src/options.js) lists every option and its default; [`web/terminal.d.ts`](web/terminal.d.ts) documents every method.

Call `term.setOptions(...)` to change options while open, or pass `undefined` to restore a default. Six options are read only when opening: `cols`, `rows`, `history`, `painter`, `words` and `wasm`.

`history` is 10,000 rows by default. 50,000 full rows take about 20 MB at a phone's width and 65 MB at 158 columns.

```js
import { THEMES } from 'bloodterm/themes.js'
import { fromGhostty } from 'bloodterm/theme.js'

term.setTheme(THEMES['Tokyo Night'])
term.setTheme({ dark: THEMES.Blood, light: THEMES['Blood Light'] })   // follows system scheme
term.setTheme({ base: '#102030', accent: '#ff8800' })                 // rest from default
term.setTheme(fromGhostty(text))
```

- `onData(bytes, from)` tells you who sent the bytes: `'user'` (typing, pastes, mouse) or `'terminal'` (replies to program queries and focus reports).
- `term.write` processes output in short slices shared across all terminals on the page, so floods never freeze it. Check `term.waiting` (queued bytes) to slow a fast program down, and do not mutate a `Uint8Array` while `term.waiting > 0`.

## Sessions and tmux

### Save and restore

`term.save()` returns the terminal state as bytes: screen, history and program modes, without pictures or the selection. Pass those bytes to `term.restore(saved)` to resume in the same terminal or a new one after a reload or reconnect.

### Keep a session on a server

`bloodterm/headless.js` runs the same core without a browser, in Node, Bun or Deno:

```js
import { openHeadless } from 'bloodterm/headless.js'

const kept = await openHeadless({ cols: 80, rows: 24 })
program.onData((bytes) => { kept.write(bytes); for (const b of browsers) b.send(bytes) })

// When a browser joins: resize the program and `kept` first, then send the snapshot
browser.send(kept.save())   // page calls term.restore(snapshot), then term.write for later bytes
```

Programs can ask a terminal for its colours and the size of its cells. To give them the page's answers, pass `theme` and `cell` (`term.cell` times `devicePixelRatio`) to `openHeadless`, and call `kept.setOptions({ theme, cell })` when another page takes over.

[`examples/server`](examples/server) is a small complete server to copy: log in and get a shell in the browser, on a phone too, that is still there after a reload or a lost connection.

### tmux windows and panes

![tmux with an editor, tests and a log side by side, and the same session on a phone, one pane at a time](docs/tmux.webp)

Import `openTerminal` from `bloodterm/tmux.js` instead of `bloodterm`, and add `bloodterm/tmux.css`. Running `tmux -CC` or `tmux -CC attach` then shows tmux windows as tabs and panes as separate terminals (one at a time on a phone). Needs tmux 3.2 or newer and adds 10 KB compressed. Combined with `save()`, a new page can rejoin an already-running session (one page at a time); on a server, open the headless terminal with `tmux: true`. Pictures work inside tmux too, if the program supports it (`kitten icat --unicode-placeholder`) and tmux has `set -g allow-passthrough on`.

## Serving, sizes and security

### Security

Program output is treated as untrusted:

- Programs cannot read the clipboard unless you supply `readClipboard`.
- Program links are restricted to `schemes` (default `http`, `https` and `mailto`); their real address is shown on hover and in a confirmation bar before a tap opens them.
- With `bloodterm/tmux.js`, any output can claim to be tmux. The view then sends tmux commands to the program, with at most numbers from the output in them. Without it, such output is ignored.
- Programs may write to the clipboard unless you set `programCopies: false`, and show pictures unless you set `pictures: false`. Stored pictures are capped at 64 MB unpacked.

### Bundlers and headers

- **Vite, webpack and Next.js** need no extra configuration.
- **esbuild**: copy `bloodterm.wasm` and `pattern.wasm` beside your output script and pass `--loader:.woff2=file` for the font.
- **WebAssembly path and MIME type**: if `bloodterm.wasm` is not beside the scripts, pass its URL as `wasm`. `pattern.wasm`, for searching with regular expressions, belongs beside it. Serve both as `application/wasm`.
- **Content Security Policy**: allow `'wasm-unsafe-eval'` in `script-src`.
- **WebGPU**: requires `https` or `localhost`. Elsewhere bloodterm uses page text, where very fast swipes can briefly show a blank band.
- **Faster first open**: when serving `web/` directly, call `preload()` from `bloodterm/preload.js` (`web/preload.js`) early so the script and WebAssembly module load in parallel. Set a `Cache-Control` header so the browser keeps them.
- **Safari**: keeps refusing a module script that once failed to load until the page reloads. Offer a reload, or serve `web/` under a second address.

### Download sizes (compressed)

- `bloodterm.wasm`: 313 KB gzip (256 KB Brotli)
- `terminal.js` and styles (`terminal.css`, `fonts.css`): 32 KB gzip
- `pattern.wasm`: 223 KB gzip (179 KB Brotli), loaded only when somebody searches with a regular expression
- `themes.js`: 4 KB gzip
- `xterm.js`: 8 KB gzip
- `tmux.js` and `tmux.css`: 10 KB gzip
- Open Mono font: 84 KB for Latin (regular, bold and italic); other character ranges load only when needed

## Use the core in a Blood program

The core has no browser code: output goes in; text, colours, links and selection come out. Needs Blood 0.0.25.

```sh
blood pkg add github:luiscleto/bloodterm@v0.4.1 --path term --name bloodterm
```

```blood
let t = bloodterm.Term.new(80, 24, 1000)   // columns, rows, rows kept above the screen
t.write("hello \x1b[1mBlood\x1b[0m")
let text = std.bytes.Bytes.new()
t.push_line(0, mut text)                   // "hello Blood"
```

## What is in Blood?

The core is Blood's terminal engine (`vt`) plus about 3,000 lines of Blood for rows, keys, selection, links, search, tmux parsing and saving. The browser side is about 3,300 lines of JavaScript for touch, phone keyboards, WebGPU and DOM rendering, tmux tabs and browser APIs. More may move to Blood over time.

For the architecture, local demo, building and tests, see [CONTRIBUTING.md](CONTRIBUTING.md).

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

- Animated GIFs sent as iTerm2 pictures show their first picture only. Pictures over 64 MB unpacked, about 16 megapixels, are not shown.
- Regular expressions have no lookahead, lookbehind or back references.
- Arabic and Hebrew words are drawn whole and right to left, but words still run left to right (as in kitty). Selecting part of a right-to-left word can highlight different letters than those under your finger. Set `joinLetters: false` for programs that reorder right-to-left text themselves.

## Licence

MIT. The engine, themes and default look are from Blood (MIT, © 2026 Anomaly), the font is Open Mono (SIL Open Font License), and [Pele](https://pele.run) draws the diagrams. See [NOTICE.md](NOTICE.md).
