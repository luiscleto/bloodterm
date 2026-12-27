# Working on bloodterm

## Build and test

`web/` is what a page serves, and it is in the repository. `npm ci`, then `./build.sh` builds all of it, with Blood 0.0.25 and `wasm-ld`. After a change in `src/` alone, `node build.mjs` is enough. Only `web/*.d.ts` and `web/fonts/` are changed directly.

```sh
blood test term                    # the core alone, 2 seconds
node test/run.mjs                  # the page in Chromium, a minute, with and without WebGPU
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
| `look.mjs` | blinking text, and signs that the font joins |
| `save.mjs` | a session on a server, in a browser that joins, after a reload |
| `tmux.mjs` | control mode, with a real tmux |
| `react.mjs` | the React component, in strict mode |
| `measure/` | speed, not run by default: `node test/measure/bench.mjs URL gpu` |

The diagrams come from `docs/*.mmd`; `docs/render.mjs` says how.

## Publish

Raise the version in `package.json`, `package-lock.json`, the two `package.blood` and README, and push the tag `v` and that version. `publish.yml` checks it and puts it on npm.

## Where things are

[How it works](README.md#how-it-works) explains the parts.

| To change | Look in |
|---|---|
| Wiring, draw loop | `src/terminal.js` |
| Output that waits | `src/output.js` |
| Options and defaults | `src/options.js`, `web/terminal.d.ts` |
| What a key, paste or click sends | `term/typing.blood` |
| Fingers, mouse, keyboard | `src/touch.js`, `pinch.js`, `mouse.js`, `typing.js`, `term/fling.blood` |
| Scrolling, sizes | `src/layout.js`, `term/term.blood` |
| How text is drawn | `src/gpu.js`, `rows.js`, `term/cells.blood`, `glyphs.blood` |
| Cursor, trail, prompt marks | `src/overlay.js`, `trail.js` |
| Selection and handles | `src/select.js`, `term/pick.blood` |
| Search and prompt jumps | `src/find.js`, `findbar.js`, `term/find.blood` |
| Links | `src/links.js`, `term/links.blood`, `broken.blood` |
| tmux's windows and panes | `src/tmux.js`, `tmuxtext.js`, `term/tmux.blood` |
| Saving and restoring, without a page | `term/save.blood`, `src/headless.js` |
| The cursor's shape and blinking | `term/cursor.blood` |
| React component | `src/react.js`, `web/react.d.ts` |
| Pictures (Kitty, Sixel) | `src/pictures.js`, `term/pictures.blood` |
| Bell, title, clipboard, progress | `src/program.js`, `term/term.blood` |
| Screen reader output | `src/reader.js`, `term/reader.blood` |
| Colours and themes | `src/theme.js`, `themes.js`, `terminal.css` |
| How the engine stores rows, links, pictures | `term/engine.blood` |
| What the core and the page tell each other | `exports/exports.blood` and `src/core.js`, always both |

## Waiting for Blood

What we do only because Blood doesn't yet. Go through it with every new Blood version. The place in the code has a comment that starts with "Until Blood".

| What we do | Where | Can go when |
|---|---|---|
| Add Sixel to the answer about what the terminal can do | `term/term.blood` | [#8971](https://github.com/anomalyco/blood/issues/8971) is fixed |
| Take titles sent with `ESC k` out of the output | `term/term.blood` | [#8972](https://github.com/anomalyco/blood/issues/8972) is fixed |
| Read tmux's control mode ourselves | `term/tmux.blood`, `Term.feed_part` | the engine takes what is between `%begin` and `%end` as an answer, whatever it says: [#9114](https://github.com/anomalyco/blood/issues/9114) |
| Write prompt marks, modes, keys, colours, tab stops, names and the hidden screen ourselves when saving | `term/save.blood` | `format_vt` writes them; not reported |
| Look for resets of the cursor in the output ourselves | `term/cursor.blood` | the engine tells a reset from a chosen still block; not reported |
| Give the engine more room for old rows when the terminal gets wider | `term/engine.blood` | it sets the room by the width of now; not reported |
| Look past prompt marks on rows that were erased | `term/find.blood` | erasing the screen removes its marks; not reported |
| Carry 28 KB of code for unpacking compressed old rows, which we never make | `web/bloodterm.wasm` | the engine can be built without it; not reported |
