# bloodterm

A touch-first web terminal, its core written in [Blood](https://github.com/anomalyco/blood). Output goes in, typed bytes come out. It is a part for your page, not an app: it knows nothing about servers or shells.

**Try it, best on a phone: https://cleto.dev/bloodterm/**

![Three phone screens: the welcome text with a drop of blood, colours and lines, and wide characters with emoji](docs/phone.webp)

## Use it in a page

```sh
npm install bloodterm
```

Without npm, take `bloodterm-0.3.6.tgz` from the [release](https://github.com/luiscleto/bloodterm/releases) and serve its `web/` folder. Nothing has to be built.

```js
import { openTerminal } from 'bloodterm'      // or './web/terminal.js'

const term = await openTerminal(element, {
  onData: (bytes) => socket.send(bytes),
  onSize: ({ cols, rows }) => resize(cols, rows),
})
socket.onmessage = (e) => term.write(new Uint8Array(e.data))
```

- `term.write` takes a string or a `Uint8Array`.
- The page also needs `web/terminal.css` (`bloodterm/terminal.css`), and `web/fonts.css` (`bloodterm/fonts.css`) for Blood's font.
- Give the element a height.
- To open the first terminal without a wait, call `preload()` from `web/preload.js` when the page loads. It fetches everything at once. Give the files a `Cache-Control` that lets the browser keep them.
- Vite, webpack and Next.js need no settings. With esbuild, copy `bloodterm.wasm` beside your script and add `--loader:.woff2=file` for the font.
- Safari keeps refusing a script that once failed to load, until the page is loaded anew. Offer that, or serve the folder under a second address.
- If `bloodterm.wasm` isn't beside the scripts, pass its address as `wasm`. Serve it as `application/wasm`.
- A content security policy has to allow `'wasm-unsafe-eval'` in `script-src`.
- WebGPU needs `https` or `localhost`. Anywhere else, page text is used. With page text, very quick swipes can briefly show an empty band.
- The download, compressed: 314 KB for the module, 33 KB for scripts and styles, 4 KB for the extra themes. With Brotli instead of gzip, the module is 256 KB. The font is 84 KB for Latin (regular, bold and italic), and more only when a character needs it.

This is an early version. It works in Chrome, Safari and Firefox.

### With React

```jsx
import { Terminal } from 'bloodterm/react.js'
import 'bloodterm/terminal.css'
import 'bloodterm/fonts.css'

<Terminal ref={setTerm} onData={send} style={{ height: 400 }} />
```

Every option is a prop. `ref` gives the terminal once it is open, with `write` and the rest. Only `cols`, `rows`, `history`, `painter`, `words` and `wasm` are read once: to change one of these, change the `key` too, which opens a new terminal. Needs React 18 or newer.

### After a reload or a lost connection

`term.save()` gives the whole terminal as bytes: screen, history and what a running program had set, but no pictures. `restore` goes on from there, in this terminal or a new one.

A server can keep a session while nobody watches, in Node, Bun or Deno:

```js
import { openHeadless } from 'bloodterm/headless.js'

const kept = await openHeadless({ cols: 80, rows: 24 })
program.onData((bytes) => { kept.write(bytes); for (const b of browsers) b.send(bytes) })
// When a browser joins: give the program and `kept` its size, then
browser.send(kept.save())      // the page calls term.restore with this, and term.write with all that follows
```

### tmux's windows and panes

Import `openTerminal` from `bloodterm/tmux.js` instead, and add `bloodterm/tmux.css`. Then `tmux -CC` or `tmux -CC attach` shows tmux's windows as tabs and its panes as terminals of their own, on a phone one at a time. It needs tmux 3.2 or newer and adds 10 KB. With `save()`, a new page can go on in a session where it is already running; only one page at a time.

## Use the core in a Blood program

The core has no page in it: output in, text, colours, links and selection out. Needs Blood 0.0.25.

```sh
blood pkg add github:luiscleto/bloodterm@v0.3.6 --path term --name bloodterm
```

```blood
let t = bloodterm.Term.new(80, 24, 1000)   // columns, rows, rows kept above the screen
t.write("hello \x1b[1mBlood\x1b[0m")
let text = std.bytes.Bytes.new()
t.push_line(0, mut text)                   // "hello Blood"
```

## Run the demo yourself

Its shell is pretended and stays in the page (`demo/shell.js`); `--shell` gives you a real one.

```sh
node demo/serve.mjs            # http://127.0.0.1:8790/
node demo/serve.mjs --shell    # also bash in a new, empty folder, for this computer only
```

## What it does

- Touch: swipes glide as everywhere else on the device. A long press selects, with handles and a Copy button. A tapped link shows its address before it opens.
- Typing: phone keyboards, input methods, dead keys, pastes, and Kitty's keyboard protocol.
- Two fingers change the text's size, and lines wrap anew.
- Reading: search, also with regular expressions, links, also those that a program broke over several lines, pictures (Kitty and Sixel), emoji, jumping between prompts, and output read aloud by screen readers.
- Staying put: text you are reading doesn't move while output arrives.
- Looks: Blood's colours by default, 42 more themes, and Ghostty's theme files. `ligatures: true` draws signs joined if your font does, such as an arrow for `=>`; Blood's font has none.

## Options and functions

[`src/options.js`](src/options.js) lists every option with its default, and [`web/terminal.d.ts`](web/terminal.d.ts) every function. `setOptions` changes options later (all except `cols`, `rows`, `history`, `painter`, `words` and `wasm`); `undefined` brings a default back.

```js
import { THEMES } from 'bloodterm/themes.js'
import { fromGhostty } from 'bloodterm/theme.js'

term.setTheme(THEMES['Tokyo Night'])
term.setTheme({ dark: THEMES.Blood, light: THEMES['Blood Light'] })   // follows the system
term.setTheme({ base: '#102030', accent: '#ff8800' })                 // the rest is the default's
term.setTheme(fromGhostty(text))
```

`write` works for a few milliseconds at a time, shared by all terminals of a page, so that no output makes it stutter. The rest follows by itself; `term.waiting` says how many bytes wait, if you want to slow the program down.

Output is not trusted. A program can't read the clipboard unless you pass `readClipboard`. Its links can only lead to the `schemes` you allow; their real address is shown on hover, and in a bar before a tap opens them. It may write to the clipboard, unless you set `programCopies: false`, and show pictures, unless you set `pictures: false`. A picture may take 64 MB unpacked.

`onData` also says who the bytes are from: the `'user'`, or the `'terminal'` itself, which answers programs' questions.

## What is in Blood?

The core: Blood's own terminal engine, `vt`, and about 2,800 lines around it for rows, keys, selection, links, search and saving. The page's side is about 3,100 lines of JavaScript: touch, phone keyboards, drawing with WebGPU, tmux's tabs, and everything that needs the browser. More of it may move to Blood.

## How it works

![The program talks to your code, your code to terminal.js, and that to the core in Blood and to one of two painters](docs/parts.svg)

The core in `term/` wraps Blood's terminal engine, `vt`, and decides everything that needs no page: what the text is, which rows changed, what a key means. The page's side in `src/` has the screen, the fingers and the browser. `src/core.js` is the only file that talks to the core, through `exports/`. `term/engine.blood` is the only one that reads the engine's own storage.

The browser scrolls, not we. That is why a swipe feels right. It also means that only the rows in view exist, so selecting has to be our own: a browser forgets a selection whose rows have left the page.

![Output is kept at once and drawn with the screen's next picture; while a finger scrolls, only rows coming into view are drawn](docs/picture.svg)

There are two painters behind one interface: WebGPU where there is any, and page text everywhere else.

![What a finger can do: scroll, tap or select](docs/touch.svg)

Every row has a place, counted from the first row there ever was. It stays the same when old rows are dropped, which is what keeps the text still.

To build, test or change it, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Others

What each says about itself, as of December 2026:

| | Engine | Draws with | |
|---|---|---|---|
| [xterm.js](https://github.com/xtermjs/xterm.js) | JavaScript | page text or WebGL | What VS Code uses, with many add-ons. Take this one if you need something proven. |
| [ghostty-web](https://github.com/coder/ghostty-web) | Ghostty's | canvas | Aims to have xterm.js's interface. |
| [wterm](https://github.com/vercel-labs/wterm) | its own in Zig, 88 KB, or Ghostty's | page text or WebGL | The browser's own selection and search work on the rows that are mounted. |
| [restty](https://github.com/wiedymi/restty) | Ghostty's | WebGPU or WebGL | Shapes text, so letters join, and has shaders. |
| bloodterm | Blood's | WebGPU or page text | Made for touch first. |

## Not there yet

- iTerm2's pictures. xterm.js's interface.
- Arabic and Hebrew: words are drawn whole and from right to left, but follow each other from left to right, as in kitty. Selecting a part of such a word selects other letters than those under the finger. `joinLetters: false` is for programs that order the letters themselves.

## Licence

MIT. The engine, the themes and the look are Blood's (MIT, © 2026 Anomaly), the font is Open Mono (Open Font License), and [Pele](https://pele.run) draws the diagrams. See [NOTICE.md](NOTICE.md).
