# A shell in the browser

A small server to read, copy and change. Whoever logs in gets a shell, on a phone too, and finds it as it was after a reload or a lost connection.

**Whoever logs in has a shell as you, with all your files.** Use a long random password, and put https in front before you open it to other computers.

Needs Node 20.6 or newer, on Linux or macOS. `node-pty` may be compiled while it installs, which takes Python, `make` and a C++ compiler.

```sh
npm ci
read -rs PASSWORD && export PASSWORD    # type at least 12 characters, then Enter
node server.js                          # http://localhost:8080
```

| Variable | |
|---|---|
| `PASSWORD` | Required. |
| `PORT`, `HOST` | Where it listens: `8080` and `127.0.0.1`, which only this computer reaches. |
| `ORIGIN` | The address people open, such as `https://shell.example.org`. Pages from any other address are refused. Default `http://localhost:PORT`. |

For other devices, let a web server on the same computer handle https. With [Caddy](https://caddyserver.com) this is all, together with `ORIGIN=https://shell.example.org`:

```
shell.example.org {
  reverse_proxy 127.0.0.1:8080
}
```

## Good to know

- Add a name to the address, such as `/#build`, for another shell. Eight can be open at once.
- Several pages can show the same shell. It has the size of the page used last.
- A shell ends 24 hours after its last page has gone, and all shells end with the server.
- A login lasts seven days. Restarting the server logs everybody out.
- After ten wrong passwords in a minute nobody can log in until the minute is over.

`server.js` has the login and the files, `shell.js` a shell and its pages, and `public/` what the browser gets.
