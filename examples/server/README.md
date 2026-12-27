# A shell in the browser

A small server to read, copy and adapt. Log in to get a shell on desktop or phone, still running after a reload or a lost connection.

**Whoever logs in has a shell as you, with all your files.** Use a long random password, and put HTTPS in front before exposing this server to other computers.

Needs Node 20.6 or newer on Linux or macOS. Installing `node-pty` may compile native code, which requires Python, `make` and a C++ compiler.

```sh
npm ci
read -rs PASSWORD && export PASSWORD    # at least 12 characters, then Enter
node server.js                          # http://localhost:8080
```

| Variable | Meaning |
|---|---|
| `PASSWORD` | Required; at least 12 characters. |
| `PORT`, `HOST` | Listen address. Default `8080` and `127.0.0.1` (this computer only). |
| `ORIGIN` | Public address people open, such as `https://shell.example.org`. Must use `https://` for anything other than `localhost` or `127.0.0.1`. Requests from other origins are refused. Default `http://localhost:PORT`. |

To reach it from other devices, put a reverse proxy on the same computer to handle HTTPS. With [Caddy](https://caddyserver.com), this is all you need alongside `ORIGIN=https://shell.example.org`:

```
shell.example.org {
  reverse_proxy 127.0.0.1:8080
}
```

## Good to know

- Add a name to the address, such as `/#build`, to open another shell. Up to eight can run at once.
- Several pages can view the same shell; it takes the size of the page used last.
- A shell ends 24 hours after its last page closes, and all shells stop when the server exits.
- A login lasts seven days. Restarting the server logs everybody out.
- After ten wrong passwords within a minute, login is blocked until that minute ends.

`server.js` handles login and static files, `shell.js` manages each shell and its connected pages, and `public/` holds the browser files.
