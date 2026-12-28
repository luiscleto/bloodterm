import { openTerminal } from 'bloodterm'
import { THEMES } from 'bloodterm/themes.js'
import 'bloodterm/terminal.css'
import 'bloodterm/fonts.css'

const term = await openTerminal(document.getElementById('terminal'), {
  theme: THEMES.Blood, // or THEMES['Tokyo Night'], THEMES.Dracula, …
  fontSize: 14,
  onData, // what is typed, as bytes
})

// There is no shell here: this answers in its place. With a server it would be a socket:
//   onData: (bytes) => socket.send(bytes)
//   socket.onmessage = (e) => term.write(new Uint8Array(e.data))
let line = ''
const decoder = new TextDecoder()
const prompt = '\x1b[1;31m›\x1b[0m '

function onData(bytes) {
  const text = decoder.decode(bytes)
  if (text.startsWith('\x1b')) return // arrows and other keys
  for (const c of text) {
    if (c === '\r') {
      term.write(`\r\n${line && `You typed \x1b[1m${line}\x1b[0m\r\n`}${prompt}`)
      line = ''
    } else if (c === '\x7f') {
      if (line) term.write('\b \b')
      line = line.slice(0, -1)
    } else if (c >= ' ') {
      line += c
      term.write(c)
    }
  }
}

term.write('Hello from \x1b[1;31mbloodterm\x1b[0m.\r\nType something and press Enter.\r\n')
term.write(`On a phone, hold a word to select it.\r\nMore: https://cleto.dev/bloodterm/\r\n\r\n${prompt}`)
term.focus()
