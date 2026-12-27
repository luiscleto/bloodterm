# Changes

## 0.4.0

- On npm: `npm install bloodterm`.
- A component for React 18 and 19, `bloodterm/react.js`. Vite 6 and 7 need no settings any more, and TypeScript accepts the imports of the CSS files.
- `term.save()` and `term.restore()`: go on after a reload or a lost connection. `bloodterm/headless.js` keeps a session on a server, without a page.
- tmux: with `openTerminal` from `bloodterm/tmux.js`, `tmux -CC` shows windows as tabs and panes as terminals. Without it, a button offers to detach.
- A long address that a program broke over several lines is one link, also in a box.
- A flood of output no longer makes the page stutter, also with several terminals. Reading it takes longer on slow devices.
- While output rushes by, screen readers hear it, and every tap opens the keyboard.
- Programs that ask are told that Sixel pictures and copying work, where you allow them.
- Titles set the way `screen` and tmux do are titles, and no longer appear as text.
- Text that a program lets blink does. It rests with the cursor, and never blinks for who asked the system for less motion. `blinkText: false` turns it off.
- `ligatures: true` draws signs joined where the font does. Until now, some fonts could join them in page text without being asked.
- The cursor you chose in the options comes back when a program resets the terminal or the cursor. It used to become a block that doesn't blink.
- Text no longer stops short of the lower edge after a bar to scroll sideways has come or gone.
- `setOptions` with an option set to `undefined` brings its default back. `term.cell` is the size of a character.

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
