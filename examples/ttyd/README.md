# bloodterm for ttyd

A single-file replacement page for [ttyd](https://github.com/tsl0922/ttyd), built for phones: native scrolling, long-press selection, swipes in full-screen programs, pinch to resize and a touch key bar (Esc, Tab, Shift+Tab, Ctrl and arrows). On a computer the key bar hides and mouse selection copies automatically, as on ttyd's default page.

## Start it

Download `ttyd.html` from the [latest release](https://github.com/luiscleto/bloodterm/releases/latest), then:

```sh
ttyd -i 127.0.0.1 -W -I ttyd.html tmux new -A -s main
```

Then open http://localhost:7681. `ttyd.html` is one self-contained file (~1.3 MB, with bloodterm's WebAssembly and Open Mono font embedded), so ttyd serves it without extra assets. To build it yourself, run `npm ci && node examples/ttyd/build.mjs` in the repository.

## Good to know

- `-W` lets you type; without it, ttyd is read-only.
- `tmux new -A -s main` keeps your session when a phone sleeps or drops its connection. Without tmux, ttyd starts a fresh command on each reconnect. Some builds of ttyd close without signalling a normal exit; the page then reconnects automatically, as ttyd's default page does.
- `-i 127.0.0.1` listens on this computer only. **Whoever can open the page has your shell.** Before exposing it to a phone over a network, put HTTPS and authentication in front (a reverse proxy, or ttyd's `--credential` and `--ssl` options). HTTPS also enables WebGPU rendering.

## Options

Supported via ttyd's `-t name=value` or URL query parameters (`?fontSize=16`, which take precedence): `fontSize`, `fontFamily`, `lineHeight`, `letterSpacing`, `cursorStyle`, `cursorBlink`, `minimumContrastRatio`, `theme`, `disableStdin`, `disableReconnect`, `disableLeaveAlert`, `closeOnDisconnect` and `titleFixed`.

Not supported: file transfers (Zmodem, trzsz) and `scrollback` (fixed at 10,000 rows).
