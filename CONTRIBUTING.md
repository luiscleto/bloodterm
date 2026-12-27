# Working on bloodterm

## Build and test

`web/bloodterm.wasm` is in the repository. To build it: `./build.sh`, with Blood 0.0.25 and `wasm-ld`.

```sh
blood test term                    # the core alone, 2 seconds
node test/run.mjs                  # the page in Chromium, half a minute, with and without WebGPU
node test/run.mjs phone shell      # only these; --gpu or --rows for one of the two
node test/run.mjs --webkit         # what needs no fingers, in WebKit; --firefox for Firefox
```

The browser tests use the demo page as a person does: with fingers, a keyboard and a mouse. They need Node and Chromium. For WebKit they need WebKitGTK, for Firefox geckodriver, and both need sway, which gives them a display without a screen.

| `test/` | |
|---|---|
| `phone.mjs` | fingers, a phone's keyboard, selecting, links, programs, a screen reader |
| `desk.mjs` | mouse, keyboard, search, other languages' input |
| `shell.mjs`, `games.mjs` | the demo's shell and what runs in it |
| `live.mjs` | a real shell behind a WebSocket |
| `host.mjs` | what a page can ask of the terminal, and what it is told |
| `harm.mjs`, `crash.mjs` | hostile output, floods, a graphics card that goes away |
| `rest.mjs` | nothing is drawn while nothing happens |
| `measure/` | speed, not run by default: `node test/measure/bench.mjs URL gpu` |

The diagrams come from `docs/*.mmd`; `docs/render.mjs` says how.

## Where things are

[How it works](README.md#how-it-works) explains the parts.

| To change | Look in |
|---|---|
| Wiring, draw loop, output queue | `web/terminal.js` |
| Options and defaults | `web/options.js`, `web/terminal.d.ts` |
| What a key, paste or click sends | `term/typing.blood` |
| Fingers, mouse, keyboard | `web/touch.js`, `pinch.js`, `mouse.js`, `typing.js`, `term/fling.blood` |
| Scrolling, sizes | `web/layout.js`, `term/term.blood` |
| How text is drawn | `web/gpu.js`, `rows.js`, `term/cells.blood`, `glyphs.blood` |
| Cursor, trail, prompt marks | `web/overlay.js`, `trail.js` |
| Selection and handles | `web/select.js`, `term/pick.blood` |
| Search and prompt jumps | `web/find.js`, `findbar.js`, `term/find.blood` |
| Links | `web/links.js`, `term/links.blood` |
| Pictures (Kitty, Sixel) | `web/pictures.js`, `term/pictures.blood` |
| Bell, title, clipboard, progress | `web/program.js`, `term/term.blood` |
| Screen reader output | `web/reader.js`, `term/reader.blood` |
| Colours and themes | `web/theme.js`, `themes.js`, `terminal.css` |
| How the engine stores rows, links, pictures | `term/engine.blood` |
| What the core and the page tell each other | `exports/exports.blood` and `web/core.js`, always both |
