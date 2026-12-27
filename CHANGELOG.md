# Changes

## 0.5.0

- `bloodterm/xterm.js`: use bloodterm in a page written for xterm.js.
- `examples/server`: a small server that gives you a shell in the browser and keeps it while you are away.
- Shows iTerm2's inline pictures, as `imgcat` sends them: PNG, JPEG, GIF (first picture) and WebP. Pictures that programs send through tmux also show in `tmux -CC` panes.
- Searching a long history no longer freezes the page. The nearest matches come first; `searching` in the result of `find` and in `onFind` says that the count still grows.
- No regular expression can hang the page any more. Blood's own engine finds them, in a file of its own that is loaded with the first pattern: if you copy `bloodterm.wasm` somewhere, copy `pattern.wasm` too.
- **Changed:** regular expressions have no lookahead, lookbehind or back references any more, the longest alternative wins, and `\w` knows all alphabets. `why` says what is wrong with a pattern.
- Search ignores capitals in all alphabets, not only in English letters.
- Without WebGPU, text is drawn faster, so a flood of output is read faster and stutters less on slow phones.
- tmux: boxes and lines are drawn as such after attaching, and rows stay in their place. The prefix key also works while an editor such as Neovim is open. A new window's pane no longer takes the focus while you type the window's name.
- tmux before 3.7: after attaching, backgrounds are complete, and pasting several lines no longer runs them one by one.
- `openHeadless` takes the page's `cell` size and `theme`, so that programs get the same answers from a server as from the page. `setOptions` changes them later.
- New for hosts: `write(output, done)` tells when output has been processed; `state`, `row()`, `clear()`, `select()`, `toRow()`, `onScroll` and `onLinkHover`.
- Fixed: `onKey` returning `false` now also stops keys that type text.
- Fixed: while you pinch at the end of a long history, the view stays there.
- Fixed: new output makes blinking text blink again after a pause.
- Fixed: a new theme no longer drops the colours that a program has set.
- `text()`, `html()` and copied HTML no longer contain stray characters where a picture was.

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
