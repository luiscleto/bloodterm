# bloodterm for ttyd

A page for [ttyd](https://github.com/tsl0922/ttyd) made for phones: long-press selection, swipes in full-screen programs, pinch to resize and a row for Esc, Tab, Ctrl and the arrows. It also works on a computer.

```sh
npm ci && node examples/ttyd/build.mjs      # in the repository; writes examples/ttyd/ttyd.html
ttyd -i lo -W -I examples/ttyd/ttyd.html tmux new -A -s main
```

Then open http://localhost:7681. The page is a single file of 1.2 MB.

- `-W` lets you type; without it, ttyd only shows the program.
- `tmux new -A -s main` keeps your session when a phone loses its connection. Without tmux, ttyd starts the program anew each time. Some builds of ttyd don't tell a page that the program has ended; then it starts again by itself, as on ttyd's own page.
- `-i lo` answers only this computer. **Whoever can open the page has your shell**: before you leave it out, read about `--credential` and `--ssl` in ttyd's manual.

## Options

These work with ttyd's `-t`, or in the page's address (`?fontSize=16`): `fontSize`, `fontFamily`, `lineHeight`, `letterSpacing`, `cursorStyle`, `cursorBlink`, `minimumContrastRatio`, `theme`, `disableStdin`, `disableReconnect`, `disableLeaveAlert`, `closeOnDisconnect` and `titleFixed`.

File transfers (Zmodem and trzsz) and `scrollback` are not supported.
