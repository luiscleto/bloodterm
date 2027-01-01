# Changes

## 0.7.4

- Built with Blood 0.0.30: 9 KB less to download; searches with a pattern load 3 KB more. Blood programs that use the core now need Blood 0.0.30.

## 0.7.3

- Fixed: programs that ask for the mouse in pixels (mode 1016) got every click and wheel turn at the top left corner. They now get the middle of the cell.
- Fixed: `close()` could fail and leave the terminal on the page after a crash inside its core.
- Built with Blood 0.0.28: 3 KB less to download, and 9 KB less for searches with a pattern. Blood programs that use the core now need Blood 0.0.28.

## 0.7.2

- `ttyd.html`: in the frame of a page of the same site, such as Home Assistant, the terminal ends above the phone's keyboard and the browser's address bar.
- The address of a tapped link shows the end of a very long server name, which says whose server it is.
- Fixed: when a page used `onKey` to keep a key that moves the focus away, the next text without a key press, as from an emoji picker, was lost.
- Fixed: on a page left open for long, the 1024th search with a pattern failed.
- Built with Blood 0.0.26: 5 KB less to download, and 10 KB less for searches with a pattern. Blood programs that use the core now need Blood 0.0.26.

## 0.7.1

- A web address that wraps inside a tmux or editor pane, beside a line drawn down the screen, is now one link.
- Two long readings of an address each show their server and the part where they differ.
- Fixed: a screen reader was given a tapped address as written, where a name before an `@` could pass for the server. It now gets the address as shown.
- Fixed: a second tap that lands on Open, Copy or "Latest" the moment they appear no longer counts when the finger stays down for a while.

## 0.7.0

- [`examples/ttyd`](https://github.com/luiscleto/bloodterm/tree/master/examples/ttyd): single-file page for ttyd built for phones, with long-press selection, swipes in full-screen programs, pinch to resize and a touch key bar.
- `bloodterm/inline.js`: embeds the WebAssembly in JavaScript for plugins and single-file pages that cannot serve `.wasm` files.
- `fromXterm(theme)` in `bloodterm/theme.js`: converts an xterm.js theme into a bloodterm theme.
- When a program-broken line leaves a web address ambiguous, tapping or clicking offers both readings, the likelier one first.
- Fixed: a web address ending at the right edge is no longer joined with an ordinary word on the next line.
- Fixed: without WebGPU, themes with an opaque selection colour no longer hide selected text.
- Fixed: dragging a selection handle sideways no longer triggers the host page's own swipe gestures.
- Fixed: colours in other CSS colour spaces (such as `oklch()`) and short ones (`#abc`) are now read correctly in themes.

## 0.6.2

- `stopGlide()`: ends the scrolling that goes on after a swipe in a full-screen program, for pages that send input to the program without the terminal.

## 0.6.1

- Fixed: after a swipe in a full-screen program, scrolling went on when a key was pressed. If that key ended the program, the rest reached the shell: as arrow keys, which could bring an old command back to the prompt, or as text such as `65;18;28M`.

## 0.6.0

- **Changed:** on a computer, the browser keeps its own keys. Shift+Insert pastes, Ctrl+Insert copies, and Ctrl with `-`, `=` or `0` zooms. Ctrl+Shift with a letter, such as R to reload, no longer reaches the program, and Ctrl with a key that has no control code, such as `1` or `,`, types nothing. Programs that use Kitty's keyboard protocol or xterm's `modifyOtherKeys` still get all of them.
- **Changed:** programs that take the mouse get one report for each notch of a mouse wheel, where it was often two.
- `wheelRows`: how many rows a program that takes the mouse moves for each wheel report. Set `1` for programs that move one row, so that swipes keep up with the finger.
- `wheelArrows: false`: no arrow keys from the wheel or swipes in full-screen programs that don't take the mouse.
- `state.wantsMouse`: whether the program takes the mouse.
- Fixed: turning a phone could report an extra size with the new width and the old height, so programs drew everything twice.

## 0.5.1

- Fixed: with WebGPU, closed terminals kept their memory until the page was reloaded.

## 0.5.0

- **Breaking:** in regular expressions, lookahead, lookbehind and back references are no longer supported, the longest alternative wins (not the first), and `\w`, `\d` and `\b` match all alphabets and digits. `Found.why` reports why a pattern failed (`'incomplete'`, `'unsupported'` or `'failed'`).
- **When updating:** regular-expression search now uses a separate WebAssembly module, `pattern.wasm`, loaded on the first pattern search. If you copy or serve `bloodterm.wasm` yourself, copy `pattern.wasm` beside it too.
- `bloodterm/xterm.js`: drop-in adapter for pages written for xterm.js, including `FitAddon`, `AttachAddon`, `SearchAddon`, `WebLinksAddon` and `SerializeAddon`.
- `examples/server`: a small, complete server for a persistent browser shell on desktop and phone.
- iTerm2 inline pictures (`imgcat`: PNG, JPEG, WebP and first frame of GIF), plus pictures passed through tmux in `tmux -CC` panes.
- Non-blocking search across long histories: nearest matches appear first, `searching` indicates results are still arriving, and no regular expression can hang the page.
- Case-insensitive search now works across all alphabets, not only ASCII letters.
- Faster page-text (`rows`) rendering, reducing stutter during heavy output on devices without WebGPU.
- `openHeadless` accepts `cell` and `theme` (and `setOptions({ cell, theme })` updates them) so server-side sessions answer program queries like the active browser page.
- New host API: `write(output, done)`, `state`, `row()`, `clear()`, `select()`, `toRow()`, `onScroll` and `onLinkHover`.
- tmux: after attaching, box-drawing lines look right and rows stay in their place. The prefix key also works in editors such as Neovim, and a new window no longer steals focus while renaming.
- tmux before 3.7: backgrounds are complete after attach, and multi-line pastes use tmux's paste buffer instead of running line by line.
- Fixed: `onKey` returning `false` now also blocks keys that insert text (while keeping browser shortcuts such as Ctrl+V).
- Fixed: pinching to resize at the bottom of a long history keeps the view at the bottom.
- Fixed: new output wakes blinking text after an idle pause.
- Fixed: changing themes no longer clears colours already set by a running program.
- Fixed: `text()`, `html()` and copied HTML replace picture placeholders with spaces instead of stray characters.

## 0.4.1

- Security: in 0.4.0, a file shown in the terminal could stop all typing and put a button in focus that types `detach-client` into the shell. Please update. tmux's control mode is now ignored unless you use `bloodterm/tmux.js`, and the button is gone.
- With `bloodterm/tmux.js`, the terminal comes back if tmux never answers.
- `openHeadless` keeps track of `tmux -CC` only with `tmux: true`.
- A terminal with more columns than fit keeps the size you gave it. In 0.4.0, its scroll bar made it fit itself again.

## 0.4.0

- Published on npm (`npm install bloodterm`); Vite 6 and 7 need no extra configuration, and TypeScript accepts the CSS imports.
- React 18 and 19 component (`bloodterm/react.js`).
- `term.save()` and `term.restore()` resume a session after a reload or lost connection; `bloodterm/headless.js` keeps a session on a server in Node, Bun or Deno.
- tmux control mode (`tmux -CC`): importing `openTerminal` from `bloodterm/tmux.js` (with `bloodterm/tmux.css`) shows windows as tabs and panes as terminals; without it, a button offers to detach.
- Heavy output no longer makes the page stutter, even with several terminals open (draining it takes a little longer on slow devices).
- Long web addresses wrapped across lines by a program are detected as one link, including inside bordered boxes.
- `ligatures: true` joins programming ligatures when the font supports them; when off, fonts in page-text mode no longer join them unasked.
- Blinking text now blinks in step with the cursor, pauses when idle, and stays steady when reduced motion is preferred (`blinkText: false` turns it off).
- Programs querying terminal capabilities are now told that Sixel pictures and clipboard writes work when those options are enabled.
- Window titles sent in `screen` and tmux format (`ESC k`) are handled as titles instead of appearing as text.
- While output streams continuously, screen readers keep announcing it and taps reliably open the on-screen keyboard.
- Your chosen cursor style and blink return after a program resets the terminal or cursor, instead of becoming a steady block.
- Text no longer stops short of the bottom edge after a horizontal scroll bar appears or disappears.
- Passing `undefined` to `setOptions` restores an option's default; `term.cell` returns the pixel size of a character cell.

## 0.3.6

- The cursor blinks by default, and starts again when you come back to the terminal. `cursorBlink: false` keeps it still.
- A tenth less to download, and one script instead of 21. The files in `web/` keep their names and are built from `src/` now. If you import another one than `terminal.js`, `preload.js`, `theme.js` or `themes.js`, it is gone.

## 0.3.5

- Blood programs that use the core now need Blood 0.0.25. For web pages nothing changes.

## 0.3.4

- Italics in Blood's font now also show in WebKitGTK browsers, such as GNOME Web. The font's file is smaller too: 25 KB instead of 45.
- Built with Blood 0.0.24. Coloured output is read in about half the time.

## 0.3.3

- The first terminal of a page opens sooner over a slow connection: module, font and WebGPU start together, and `preload()` fetches everything ahead.
- The first text no longer waits for a slow font or graphics card. It appears in another font or as page text, and changes when they are ready.
- A slow double tap on the bar of a link no longer reaches "Latest" either.

## 0.3.2

- "Latest" floats above the bar of a tapped link instead of covering its buttons. The bar of a selection and the tip of a link keep clear of it too.
- A link over four or more rows is underlined on all of them.
- A double tap on a link no longer presses what appears under the finger.

## 0.3.1

- A long press no longer closes Android's keyboard, which moved the text away under the finger.
- Slanted characters are no longer cut off at the edge of their cell.
- An address that a program broke at the last column is one link, as in kitty.

## 0.3.0

- `pictures: false` keeps programs from showing pictures.
- `onData(bytes, from)` says whether the `'user'` or the `'terminal'` itself sends the bytes.

## 0.2.0

- Two fingers, on a phone or a trackpad, change the text's size, so it stays sharp. `pinchText: false` leaves pinching to the page; `onFontSize` tells the new size.
- Words in Arabic, Hebrew, Hindi, Bengali, Tamil, Khmer and other scripts whose letters join are drawn whole, right to left where they are. `joinLetters: false` turns it off.
- Search takes regular expressions: the button `.*`, or `find(text, { pattern: true })`.
- The search bar has two rows in a narrow terminal.
- Beside a scroll bar that takes room, the last two columns are in view.
- A new font size keeps the place that is being read.
- Android keyboards that compose words send each letter at once, so programs like Vim react to it.

## 0.1.1

- A suggestion tapped on a phone's keyboard replaces the right letters.
- `touchKeyboard: false`: taps no longer open the phone's keyboard, for programs that are only tapped.
- A full-screen program that is wider than the view can be moved sideways with a finger.
- A screen reader is told what comes right after the screen was cleared.
- `clear` no longer leaves the marks of old commands beside the text.
- A demo to play with: https://cleto.dev/bloodterm/

## 0.1.0

The first version. The interface can still change before 1.0; changes that break something will be listed here.
