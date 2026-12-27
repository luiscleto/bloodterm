// A small host as it is written for xterm.js. It has to compile and to run with both.
import { FitAddon } from '@xterm/addon-fit'
import { Terminal, type IDisposable, type ITerminalAddon, type ITerminalInitOnlyOptions, type ITerminalOptions } from '@xterm/xterm'

class Counter implements ITerminalAddon {
  ended = 0
  activate(terminal: Terminal): void { terminal.onBell(() => { said.push(['rang', terminal.cols > 0]) }) }
  dispose(): void { this.ended++ }
}
class Hosted extends Terminal {
  fitAddon = new FitAddon()
  counter = new Counter()
  constructor(options?: ITerminalOptions & ITerminalInitOnlyOptions) {
    super(options)
    this.loadAddon(this.fitAddon)
    this.loadAddon(this.counter)
  }
}
const said: [string, unknown][] = []
const listening: IDisposable[] = []
const text = (term: Terminal, from = 0, to = term.buffer.active.length): string[] => {
  const all: string[] = []
  for (let y = from; y < to; y++) {
    const line = term.buffer.active.getLine(y)
    if (line) all.push(`${line.isWrapped ? '+' : ''}${line.translateToString(true)}`)
  }
  return all
}
const start = (id: string, options: ITerminalOptions & ITerminalInitOnlyOptions = {}): Hosted => {
  const parent = document.getElementById(id)!, term = new Hosted(options)
  term.open(parent)
  listening.push(
    term.onData((data) => said.push(['data', data])), term.onBinary((data) => said.push(['binary', data])),
    term.onKey(({ key, domEvent }) => said.push(['key', [key, domEvent.key]])), term.onResize(({ cols, rows }) => said.push(['resize', [cols, rows]])),
    term.onTitleChange((title) => said.push(['title', title])), term.onSelectionChange(() => said.push(['selection', term.getSelection()])),
    term.onScroll((y) => said.push(['scroll', y])), term.onWriteParsed(() => said.push(['parsed', 0])),
  )
  return term
}
const written = (term: Terminal, data: string | Uint8Array): Promise<void> => new Promise((done) => term.write(data, done))
// What was said since the last call, of these kinds.
const told = (...kinds: string[]): unknown[] => said.splice(0).filter(([kind]) => kinds.includes(kind)).map(([kind, value]) => (kinds.length > 1 ? [kind, value] : value))
Object.assign(window, { Terminal, FitAddon, start, written, text, told, listening, ready: true })
