# Working on bloodterm

## Build

`web/` is what pages serve, and its built files are committed to the repository. Run `npm ci` once, then `./build.sh` to build everything (requires Blood 0.0.26 and `wasm-ld` from the `lld` package).

After changing only `src/`, `node build.mjs` is enough (it also embeds `web/*.wasm` into `web/inline.js` and `web/inline-pattern.js`). `node build.mjs --check` checks that `web/` matches `src/` and `web/*.wasm` without writing files. Only `web/*.d.ts` and `web/fonts/` are edited by hand.

## Run the demo

By default the demo uses a simulated shell in the browser (`demo/shell.js`). Pass `--shell` to run a real `bash` in a new empty temporary folder, reachable only from this computer.

```sh
node demo/serve.mjs            # http://127.0.0.1:8790/
node demo/serve.mjs --shell    # prints a URL with a one-time key
```

## Test

```sh
blood test term                    # core unit tests (~2 seconds)
blood test pattern                 # regular-expression module unit tests
node test/run.mjs                  # browser tests in Chromium (~1 minute), with and without WebGPU
node test/run.mjs phone shell      # run selected suites; --gpu or --rows for one painter
node test/run.mjs --webkit         # non-touch suites in WebKit; --firefox for Firefox
TMUX_BIN=/path/to/tmux node test/run.mjs tmux   # test against a specific tmux binary
```

The browser tests drive the demo page with touch, keyboard and mouse. They need Node and Chromium. `--webkit` needs WebKitGTK, `--firefox` needs `geckodriver`, and both need `sway` for a headless display.

| `test/` | Covers |
|---|---|
| `phone.mjs` | touch scrolling, phone keyboard, selection, links, full-screen programs, screen reader |
| `desk.mjs` | mouse, keyboard, search, non-Latin input methods |
| `shell.mjs`, `games.mjs` | the demo's simulated shell and its programs |
| `live.mjs` | a real shell over a local server |
| `host.mjs` | host API, options, callbacks and limits |
| `harm.mjs`, `crash.mjs` | hostile output, output floods, lost GPU context |
| `rest.mjs` | idle terminal does no redraws |
| `look.mjs` | blinking text and font ligatures |
| `save.mjs` | headless server session, browser rejoin, reload restore |
| `tmux.mjs` | tmux control mode with a real `tmux` |
| `xterm.mjs` | `bloodterm/xterm.js`, compared with the real xterm.js |
| `ttyd.mjs` | the page for ttyd: against a stand-in, and the real `ttyd` if it is installed (needs `npm ci` in `examples/server`) |
| `server.mjs` | the example server: login, lost connections, several pages (needs `npm ci` in `examples/server`) |
| `react.mjs` | `<Terminal>` component in React strict mode |
| `measure/` | benchmarks (not run by default): `node test/measure/bench.mjs URL gpu` |

Diagrams are rendered from `docs/*.mmd`; see `docs/render.mjs`.

## How it works

![The program talks to your code, your code to terminal.js, and that to the core in Blood and to one of two painters](docs/parts.svg)

The core in `term/` wraps Blood's terminal engine (`vt`) and handles everything independent of the browser: rows, diffs, keys, selection, links, search, pictures, tmux parsing and saving. The browser side in `src/` handles rendering, touch, keyboards and DOM APIs. `src/core.js` is the only file that calls the main WebAssembly module (`exports/`), and `src/match.js` is the only file that calls the regular-expression module (`pattern/`). `term/engine.blood` is the only file that reads `vt`'s internal storage.

The browser handles scrolling natively so swipes feel natural. Because only visible rows are mounted, bloodterm manages selection itself (browsers drop native selections once rows leave the DOM).

![Output is kept at once and drawn with the screen's next picture; while a finger scrolls, only rows coming into view are drawn](docs/picture.svg)

Two painters sit behind one interface: WebGPU (`src/gpu.js`) when available, and page text (`src/rows.js`) elsewhere.

![What a finger can do: scroll, tap or select](docs/touch.svg)

Every row has a permanent `place`, counted upwards from the first row ever created. Dropping old scrollback rows never changes a row's `place`, which keeps the reader's position steady while output arrives.

## Where things are

| Area | Files |
|---|---|
| Wiring and draw loop | `src/terminal.js` |
| Output queue and time slicing (also used for searches) | `src/output.js` |
| Options and defaults | `src/options.js`, `web/terminal.d.ts` |
| Key, paste and mouse encoding | `term/typing.blood` |
| Touch, pinch, mouse and typing | `src/touch.js`, `pinch.js`, `mouse.js`, `typing.js`, `term/fling.blood` |
| Scrolling and grid sizing | `src/layout.js`, `term/term.blood` |
| Text rendering | `src/gpu.js`, `rows.js`, `term/cells.blood`, `glyphs.blood` |
| Cursor, trail and prompt marks | `src/overlay.js`, `trail.js`, `term/cursor.blood` |
| Selection and touch handles | `src/select.js`, `term/pick.blood` |
| Search and prompt jumps | `src/find.js`, `findbar.js`, `match.js`, `term/find.blood`, `pattern/` |
| Links and wrapped addresses | `src/links.js`, `term/links.blood`, `broken.blood` |
| tmux windows and panes | `src/tmux.js`, `tmuxtext.js`, `tmux.css`, `web/tmux.d.ts`, `term/tmux.blood`, `wrapped.blood` |
| Save, restore and headless mode | `term/save.blood`, `src/headless.js`, `web/headless.d.ts` |
| Preloading and inline WebAssembly | `src/preload.js`, `inline.js`, `inline-pattern.js`, `web/preload.d.ts`, `inline.d.ts` |
| React component | `src/react.js`, `web/react.d.ts` |
| xterm.js adapter | `src/xterm.js`, `web/xterm.d.ts` |
| Basic example | `examples/basic/` |
| Example server | `examples/server/` |
| Page for ttyd | `examples/ttyd/`; `node examples/ttyd/build.mjs` writes `ttyd.html` |
| Pictures (Kitty, Sixel, iTerm2) | `src/pictures.js`, `term/pictures.blood`, `files.blood` |
| Bell, title, clipboard and progress | `src/program.js`, `term/term.blood` |
| Screen-reader output | `src/reader.js`, `term/reader.blood` |
| Colours and themes | `src/theme.js`, `themes.js`, `terminal.css`, `web/theme.d.ts`, `themes.d.ts` |
| Engine storage access | `term/engine.blood` |
| Core–browser boundary | `exports/exports.blood` and `src/core.js` (update both and bump `INTERFACE`); for regular expressions `pattern/pattern.blood` and `src/match.js` |

## Waiting for Blood

Workarounds kept only until Blood supports them. Review this table with each new Blood release. Each workaround in code has a comment starting with `"Until Blood"`.

| Workaround | Where | Can go when |
|---|---|---|
| Add Sixel to the primary device-attributes reply | `term/term.blood` | [#8971](https://github.com/anomalyco/blood/issues/8971) is fixed |
| Rewrite `screen` titles (`ESC k ... ESC \`) into OSC 2 titles | `term/term.blood` | [#8972](https://github.com/anomalyco/blood/issues/8972) is fixed |
| Parse tmux control mode ourselves | `term/tmux.blood`, `Term.feed_part` | `vt` treats everything between `%begin` and `%end` as a command reply: [#9114](https://github.com/anomalyco/blood/issues/9114) |
| Write prompt marks, modes, keys, colours, tab stops, names and the hidden screen ourselves when saving | `term/save.blood` | `format_vt` writes them; not reported |
| Scan output for cursor resets ourselves | `term/cursor.blood` | `vt` distinguishes a reset from a chosen steady block; not reported |
| Grow scrollback byte budget when the terminal widens | `term/engine.blood` | `vt` sizes scrollback for the current width; not reported |
| Ignore stale prompt marks on erased rows | `term/find.blood` | erasing the screen clears its marks; not reported |
| Keep old rows uncompressed | `term/engine.blood` | a new width no longer unpacks them all at once: [#9433](https://github.com/anomalyco/blood/issues/9433) |
| Ship 28 KB of cold-scrollback decompression code we never use | `web/bloodterm.wasm` | `vt` can be built without it; not reported |

## Publish

Update the version in `package.json`, `package-lock.json`, `term/package.blood`, `exports/package.blood`, `pattern/package.blood`, `README.md`, `CHANGELOG.md` and `examples/server`, then push the tag `v<version>`. `.github/workflows/publish.yml` checks that the tag matches `package.json` and that `web/` is up to date, then stages the release on npm for maintainer approval (`npm stage list`, `npm stage approve`).
