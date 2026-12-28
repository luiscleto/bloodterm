// A small pretended shell, all of it in the page: files, pipes, history, completing, and programs
// that take the whole screen. A program is (end) => { input, tick, size, stop, hints }, and ends
// itself with end(code, what to say); `inline` ones stay between the lines. `host` is the page around it; see demo.js.
import { lineEditor } from './line.js'
import { HOME, makeFiles } from './files.js'
import { mines } from './mines.js'
import { rain } from './rain.js'
import { themePicker } from './picker.js'
import { busyFrame, colours, dropArt, emoji, log, pager, pictures, recorded } from './samples.js'

const bold = (s) => `\x1b[1m${s}\x1b[0m`, grey = (s) => `\x1b[90m${s}\x1b[0m`, red = (s) => `\x1b[31m${s}\x1b[0m`, blue = (s) => `\x1b[1;34m${s}\x1b[0m`
const link = (uri, text) => `\x1b]8;;${uri}\x1b\\${text}\x1b]8;;\x1b\\`
const LEAVE = '\x1b[?1000l\x1b[?1006l\x1b[?1049l\x1b[?25h\x1b[0m'
const REPO = 'https://github.com/luiscleto/bloodterm'
// What the buttons offer first, in this order, until it was tried.
const boxed = (text, n) => `┌${'─'.repeat(n + 2)}┐\n${text.match(new RegExp(`.{1,${n}}`, 'g')).map((part) => `│ ${part.padEnd(n)} │\n`).join('')}└${'─'.repeat(n + 2)}┘\n`
const TOUR = ['help', 'mines', 'theme', 'rain', 'pictures', 'cat touch.txt', 'emoji', 'nvim', 'top', 'bench', 'build', 'colors', 'links', 'tail -f log.txt', 'less log.txt']

class Failure extends Error { constructor(text, code = 1) { super(text); this.code = code } }
const fail = (text, code) => { throw new Failure(text, code) }

// Cuts a line into words and the signs between commands. Quotes keep spaces.
const SIGNS = ['&&', '>>', '|', '>', ';']
const cutLine = (text) => {
  const all = []
  let word = null
  const done = () => { if (word !== null) all.push({ word }); word = null }
  for (let i = 0; i < text.length; i++) {
    const c = text[i], sign = SIGNS.find((s) => text.startsWith(s, i))
    if (c === '"' || c === "'") { const to = text.indexOf(c, i + 1); if (to < 0) fail('a quote is still open', 2); word = (word ?? '') + text.slice(i + 1, to); i = to } else if (c === ' ') done()
    else if (sign) { done(); all.push({ sign }); i += sign.length - 1 } else word = (word ?? '') + c
  }
  done()
  return all
}
// Breaks text between words, so that it can be read on a narrow screen.
const wrap = (text, cols) => text.replace(/\n$/, '').split('\n').flatMap((line) => {
  const rows = ['']
  // The space after a word may stick out.
  for (const w of line.match(/\S+\s*|\s+/g) ?? []) { if (rows.at(-1) && rows.at(-1).length + w.trimEnd().length > cols) rows.push(''); rows[rows.length - 1] += w }
  return rows.map((r) => r.trimEnd())
})

export function shell(term, host) {
  const root = makeFiles(), tried = new Set()
  root.get('home').get('you').set('log.txt', log(400).replace(/\r/g, ''))
  let place = HOME, code = 0, program = null, waiting = ''

  // ---- Files
  const full = (path) => { const parts = []; for (const p of (path.startsWith('/') ? path : `${path.startsWith('~') ? HOME + path.slice(1) : `${place}/${path}`}`).split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p) } return `/${parts.join('/')}` }
  const find = (path) => full(path).split('/').filter(Boolean).reduce((f, p) => (f instanceof Map ? f.get(p) : undefined), root)
  const read = (path) => { const f = find(path); if (f === undefined) fail(`${path}: no such file`); if (f instanceof Map) fail(`${path}: is a folder`); return f }
  const spotOf = (path) => { const at = full(path), cut = at.lastIndexOf('/'), dir = find(at.slice(0, cut) || '/'), name = at.slice(cut + 1); if (!(dir instanceof Map) || !name) fail(`${path}: no such folder`); return { dir, name } }
  const write = (path, text, add) => { const { dir, name } = spotOf(path), was = dir.get(name); if (was instanceof Map) fail(`${path}: is a folder`); dir.set(name, (add ? was ?? '' : '') + text) }
  const short = (path) => (path === HOME || path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path)
  const input = (args, before) => (args.length ? args.map(read).join('') : before ?? fail('which file?'))
  const wrapped = (text) => wrap(text, term.size.cols).join('\n') + '\n'

  // ---- Commands: (args, what came through a pipe) => text, a program, or a promise of either
  const help = () => {
    const wide = 11, room = term.size.cols - wide - 2
    let s = ''
    for (const [title, names] of GROUPS) {
      s += `\n${red(title)}\n`
      for (const n of names) wrap(ABOUT[n], room).forEach((row, i) => { s += `  ${i ? ' '.repeat(wide) : bold(n) + ' '.repeat(wide - n.length)}${row}\n` })
    }
    return `${s}\n${red('Files')}\n${wrap(FILE_NAMES.join(', '), term.size.cols - 2).map((r) => `  ${r}\n`).join('')}\n${grey(wrapped('Tab completes, the arrows recall, | > ; && work.'))}`
  }
  const COMMANDS = {
    __proto__: null,
    help,
    ls(args) {
      const all = args.includes('-a') || args.includes('-la'), path = args.find((a) => a[0] !== '-') ?? '.', f = find(path)
      if (f === undefined) fail(`${path}: no such file`)
      if (!(f instanceof Map)) return `${path}\n`
      const names = [...f].filter(([n]) => all || n[0] !== '.').sort(([a], [b]) => (a < b ? -1 : 1)), wide = Math.max(0, ...names.map(([n]) => n.length)) + 3, across = Math.max(1, Math.floor(term.size.cols / wide))
      return names.map(([n, v], i) => (v instanceof Map ? blue(`${n}/`) : n) + (i % across === across - 1 || i === names.length - 1 ? '\n' : ' '.repeat(wide - n.length - (v instanceof Map ? 1 : 0)))).join('')
    },
    cd([path = '~']) { const f = find(path); if (!(f instanceof Map)) fail(`${path}: no such folder`); place = full(path); return '' },
    pwd: () => `${place}\n`,
    cat: (args, before) => { const text = input(args, before); return args.length === 1 && /\.txt$/.test(args[0]) && args[0] !== 'log.txt' ? wrapped(text) : text },
    less(args, before) { const text = input(args, before); return (end) => pager(term, () => wrap(text, term.size.cols), end) },
    tail(args, before) {
      const text = input(args.filter((a) => a[0] !== '-'), before)
      if (!args.includes('-f')) return `${text.replace(/\n$/, '').split('\n').slice(-10).join('\n')}\n`
      // Only the log goes on.
      let n = 400
      return () => { say(text.split('\n').slice(-11).join('\n')); return { inline: true, hints: () => [['stop', '\x03']], tick() { if (args.at(-1).endsWith('log.txt')) { say(log(1, n)); n++ } } } }
    },
    echo: (args) => `${args.join(' ')}\n`,
    grep([what, ...files], before) {
      if (!what) fail('what to look for?')
      const hits = input(files, before).split('\n').filter((l) => l.replace(/\x1b\[[\d;]*m/g, '').toLowerCase().includes(what.toLowerCase()))
      if (!hits.length) fail('')
      // Marks only plain lines: in coloured ones the word can be cut by a colour.
      return hits.map((l) => { const at = l.includes('\x1b') ? -1 : l.toLowerCase().indexOf(what.toLowerCase()); return at < 0 ? l : l.slice(0, at) + `\x1b[1;31m${l.slice(at, at + what.length)}\x1b[0m` + l.slice(at + what.length) }).join('\n') + '\n'
    },
    head: (args, before) => { const n = Number(args.find((a) => /^-\d+$/.test(a))?.slice(1) ?? 10); return `${input(args.filter((a) => a[0] !== '-'), before).split('\n').slice(0, n).join('\n').replace(/\n$/, '')}\n` },
    sort: (args, before) => `${input(args, before).replace(/\n$/, '').split('\n').sort().join('\n')}\n`,
    wc: (args, before) => { const text = input(args, before); return `${text.split('\n').length - 1} lines, ${text.split(/\s+/).filter(Boolean).length} words\n` },
    mkdir([path]) { if (!path) fail('which name?'); const { dir, name } = spotOf(path); if (dir.has(name)) fail(`${path}: is there already`); dir.set(name, new Map()); return '' },
    rm(args) {
      const paths = args.filter((a) => a[0] !== '-')
      if (!paths.length) fail('which file?')
      if (paths.some((p) => ['/', '/*', '/home'].includes(p) || full(p) === HOME)) return (end) => rain(term, () => end(1, `${red('You cut too deep.')} It has healed, this time.\n`))
      for (const p of paths) { const { dir, name } = spotOf(p); if (!dir.delete(name)) fail(`${p}: no such file`) }
      return ''
    },
    history: () => editor.history.map((h, i) => `${grey(String(i + 1).padStart(3))}  ${h}\n`).join(''),
    clear: () => '\x1b[H\x1b[2J\x1b[3J',
    true: () => '', false: () => fail(''),

    theme(args) {
      const name = args.join(' ').toLowerCase()
      if (!name) return (end) => themePicker(term, host, end)
      const found = host.themes.find((t) => t.toLowerCase() === name)
      if (!found) fail(`no theme called ${args.join(' ')}; run theme to see all`)
      host.setTheme(found)
      return ''
    },
    async painter([to]) {
      const now = term.painter, want = { gpu: 'gpu', webgpu: 'gpu', rows: 'rows', text: 'rows' }[to?.toLowerCase()] ?? (to ? fail(`${to}: gpu or rows?`) : now === 'gpu' ? 'rows' : 'gpu')
      const got = await host.usePainter(want)
      return got === want ? `This is drawn ${got === 'gpu' ? 'by WebGPU' : 'as page text'} now.\n` : 'This browser has no WebGPU here, so it stays page text.\n'
    },
    copy(args, before) { const text = args.join(' ') || (before ?? '').trimEnd(); if (!text) fail('what to copy?'); return `\x1b]52;c;${btoa(String.fromCharCode(...new TextEncoder().encode(text.slice(0, 50000))))}\x07Sent to your clipboard.\n` },
    colors: colours, emoji, pictures,
    links: () => `A program's own: ${link(REPO, 'where this lives')}\nOne in the text: https://cleto.dev/bloodsweeper/\nOne of this page: src/main.blood:12:3\nOne that a program broke, in a box:\n${boxed('https://github.com/luiscleto/bloodterm/blob/master/CHANGELOG.md', 30)}${grey('Tap one, or point at it.')}\n`,
    keys: () => (end) => { term.write(grey('Shows what each key sends. Ctrl+C ends it.\r\n')); return { inline: true, hints: () => [['stop', '\x03']], input: (data) => term.write(`${JSON.stringify(data).slice(1, -1).replace(/\\u001b/g, 'ESC ')}\r\n`) } },
    mines: () => (end) => mines(term, end), rain: () => (end) => rain(term, end),
    top: () => (end) => {
      let n = 0
      const draw = () => { const { cols, rows } = term.size; term.write(busyFrame(n++, cols, rows)) }
      term.write('\x1b[?1049h\x1b[?25l'); draw()
      return { tick: draw, size: draw, hints: () => [['quit', 'q']], input: (data) => { if (/q/.test(data)) end() } }
    },
    nvim: () => async (end) => { const now = await recorded(term); return { ...now, size() {}, stop() { now.stop(); term.write('\x1bc') }, hints: () => [['quit', 'q']], input: (data) => { if (/q/.test(data)) end(0, grey('That was a recording of a real session.\n')) } } },
    async bench() {
      const mega = 8, chunk = log(2000), times = Math.ceil(mega * 1e6 / chunk.length), from = performance.now()
      for (let i = 0; i < times; i++) term.write(chunk)
      while (term.waiting) await new Promise((r) => setTimeout(r, 5))
      const s = (performance.now() - from) / 1000
      return `\n${bold(`${(times * chunk.length / 1e6 / s).toFixed(0)} MB a second`)}, ${Math.round(times * 2000 / 1000)},000 lines in ${s.toFixed(2)} s, drawn ${term.painter === 'gpu' ? 'by WebGPU' : 'as page text'}.\n`
    },
    build: () => (end) => {
      const parts = ['drop', 'vein', 'pulse', 'clot', 'page', 'glyphs', 'scroll', 'touch'], start = performance.now()
      let done = 0
      return {
        inline: true,
        hints: () => [['stop', '\x03']],
        tick() {
          const at = Math.min(100, Math.floor((performance.now() - start) / 32))
          while (done < parts.length && at >= (done + 1) * 12) term.write(`\r\x1b[K\x1b[32m   building\x1b[0m ${parts[done++]}\r\n`)
          const wide = Math.min(30, term.size.cols - 12), full = Math.round(at / 100 * wide)
          term.write(`\x1b]9;4;1;${at}\x07\r\x1b[K\x1b[31m${'━'.repeat(full)}\x1b[90m${'━'.repeat(wide - full)}\x1b[0m ${at}%`)
          if (at === 100) end(1, `\x07\x1b[1;31merror\x1b[0m${bold(': use of moved value `drop`')}\n  \x1b[34m-->\x1b[0m src/main.blood:12:3\n${grey('Only pretended. The bar at the top and the mark beside the prompt are real.')}\n`)
        },
        stop: () => term.write('\x1b]9;4;0\x07\r\x1b[K'),
      }
    },
    drop: () => dropArt(term.theme.base, 26).rows.map((r) => ` ${r}\n`).join(''),
    blood: ([what]) => (what === 'run' ? () => '' : `Blood is the language this is written in: ${link('https://github.com/anomalyco/blood', 'github.com/anomalyco/blood')}\n`),
    sudo: () => fail('you have no power here, only a prompt'),
    vim: () => COMMANDS.nvim(), exit: () => 'There is no way out. Close the tab.\n',
  }
  COMMANDS.colours = COMMANDS.colors
  const ABOUT = {
    mines: 'a minefield to tap on', rain: 'blood, running down; tap it', theme: '43 themes to tap through', nvim: 'a recorded Neovim session', top: 'a busy full screen',
    pictures: 'Kitty and Sixel pictures', emoji: 'wide characters and emoji', colors: 'colours, lines and styles', links: 'kinds of links', build: 'progress, a bell and a failure', bench: 'how fast it reads', painter: 'WebGPU or page text', copy: 'puts words into your clipboard', keys: 'shows what keys send',
  }
  const GROUPS = [['Play', ['mines', 'rain', 'theme', 'nvim', 'top']], ['Look', ['pictures', 'emoji', 'colors', 'links', 'build', 'bench', 'painter', 'copy', 'keys']]]
  const FILE_NAMES = ['ls', 'cat', 'less', 'cd', 'pwd', 'grep', 'head', 'tail', 'sort', 'wc', 'echo', 'mkdir', 'rm', 'history', 'clear']

  // ---- Running a line
  const say = (text) => { if (text) term.write(text.replace(/\r?\n/g, '\r\n')) }
  const runOne = async (tokens) => {
    // [{ args, to, add }]: commands joined by pipes, and the file the last one writes to.
    const stages = [{ args: [] }]
    for (let i = 0; i < tokens.length; i++) {
      const { word, sign } = tokens[i], now = stages.at(-1)
      if (word !== undefined) now.args.push(word)
      else if (sign === '|') stages.push({ args: [] })
      else { now.to = tokens[++i]?.word ?? fail(`${sign} needs a file`, 2); now.add = sign === '>>' }
    }
    let text
    for (const [i, { args: [name, ...args], to, add }] of stages.entries()) {
      if (!name) fail('a command is missing', 2)
      const command = COMMANDS[name] ?? fail(`${name}: not found; try help`, 127)
      let got
      try { got = await command(args, text) } catch (e) { if (e instanceof Failure && e.message) e.message = `${name}: ${e.message}`; throw e }
      if (typeof got === 'function') {
        if (i < stages.length - 1 || to) fail(`${name}: wants the screen for itself`)
        return start(got)
      }
      text = got
      if (typeof text !== 'string') return start(() => text)
      if (to) { write(to, text, add); text = '' }
    }
    say(text)
    return 0
  }
  // Runs a program until it ends; gives its code.
  const start = (open) => new Promise((ok) => {
    let ended = false
    const end = (result = 0, words = '') => {
      if (ended) return
      ended = true
      const was = program
      program = null
      was?.stop?.()
      if (was && !was.inline) term.write(LEAVE)
      term.setOptions({ touchKeyboard: true })
      say(words); ok(result)
    }
    // What is typed before it has started is lost, except Ctrl+C.
    program = { input() {}, end, inline: true, starting: true }
    void Promise.resolve(open(end)).then((now) => {
      if (ended) { now?.stop?.(); return }
      program = { ...now, end }
      // Programs with the whole screen are tapped, so the phone's keyboard stays away.
      if (!now.inline) term.setOptions({ touchKeyboard: false })
      host.changed()
    })
  })
  const enter = async (line) => {
    term.write('\x1b]133;C\x07')
    tried.add(line.trim()); tried.add(line.trim().split(' ')[0])
    busy = true
    host.changed()
    try {
      const all = cutLine(line)
      code = 0
      for (let from = 0; from < all.length;) {
        const to = all.findIndex((t, i) => i >= from && (t.sign === ';' || t.sign === '&&')), part = all.slice(from, to < 0 ? undefined : to)
        if (part.length) try { code = await runOne(part) } catch (e) { if (!(e instanceof Failure)) throw e; code = e.code; if (e.message) say(`${red(e.message)}\n`) }
        if (closed || to < 0 || (all[to].sign === '&&' && code)) break
        from = to + 1
      }
    } catch (e) { code = 2; say(`${red(e instanceof Failure ? e.message : 'That broke the shell, not the terminal.')}\n`); if (!(e instanceof Failure)) console.error(e) }
    if (closed) return
    busy = false
    term.write(`\x1b]133;D;${code}\x07`)
    editor.start()
    const more = waiting; waiting = ''
    if (more) take(more)
    host.changed()
  }

  // ---- The line
  let busy = false, closed = false
  const complete = (before) => {
    const start = Math.max(...['|', ';', '&&'].map((s) => { const at = before.lastIndexOf(s); return at < 0 ? 0 : at + s.length })), now = before.slice(start), lead = now.length - now.trimStart().length
    const words = now.trimStart(), space = words.indexOf(' ')
    if (space < 0) return { from: start + lead, options: Object.keys(COMMANDS).filter((c) => c.startsWith(words)).sort() }
    const name = words.slice(0, space), last = before.lastIndexOf(' ') + 1, part = before.slice(last)
    if (name === 'theme') { const from = start + lead + space + 1, t = before.slice(from).toLowerCase(); return { from, options: host.themes.filter((n) => n.toLowerCase().startsWith(t)) } }
    if (name === 'painter') return { from: last, options: ['gpu', 'rows'].filter((n) => n.startsWith(part)) }
    if (!FILES.has(name)) return { from: last, options: [] }
    const cut = part.lastIndexOf('/') + 1, dir = find(part.slice(0, cut) || '.')
    if (!(dir instanceof Map)) return { from: last, options: [] }
    return { from: last, options: [...dir].filter(([n]) => n.startsWith(part.slice(cut)) && (n[0] !== '.' || part[cut] === '.')).map(([n, v]) => part.slice(0, cut) + n + (v instanceof Map ? '/' : '')).sort() }
  }
  const FILES = new Set(['ls', 'cd', 'cat', 'less', 'grep', 'head', 'tail', 'sort', 'wc', 'rm', 'mkdir', 'echo'])
  // Known commands bright, unknown ones red, quotes and signs in their own colours.
  const paint = (text) => {
    let first = true
    return text.replace(/("[^"]*"?|'[^']*'?)|(&&|>>|[|;>])|([^\s"'|;>&]+)/g, (all, quote, sign, word) => {
      if (quote) return `\x1b[33m${quote}\x1b[0m`
      if (sign) { first = sign[0] !== '>'; return `\x1b[35m${sign}\x1b[0m` }
      if (!first) return word
      first = false
      return COMMANDS[word] ? `\x1b[1m${word}\x1b[0m` : Object.keys(COMMANDS).some((c) => c.startsWith(word)) ? word : `\x1b[31m${word}\x1b[0m`
    })
  }
  const editor = lineEditor(term, {
    prompt() { const at = short(place); return { text: `\x1b]133;A\x07\x1b[?2004h${at === '~' ? '' : `\x1b[34m${at}\x1b[0m `}\x1b[1;${code ? 33 : 31}m›\x1b[0m \x1b]133;B\x07`, wide: (at === '~' ? 0 : at.length + 1) + 2 } },
    complete, paint,
    enter: (line) => void enter(line),
    leave() { term.write('\r\n'); void enter('exit') },
  })
  const take = (data) => {
    while (data) {
      if (program) { if (data.includes('\x03')) program.end(130, '\x1b[90m^C\x1b[0m\n'); else program.input?.(data); break }
      // Until the command has ended, as a real terminal keeps it.
      if (busy) { waiting = data.includes('\x03') ? '' : waiting + data; break }
      data = editor.input(data)
    }
    host.changed()
  }

  const greet = () => {
    // The drop gets smaller where the facts beside it would not fit; they need 20 columns.
    const { cols } = term.size, { rows, wide } = [26, 22, 18, 14].map((high) => dropArt(term.theme.base, high)).find((d, i) => i === 3 || d.wide + 3 + 20 <= cols), fact = (k, v) => `${grey(k.padEnd(8))}${v}`
    const swatches = (from) => Array.from({ length: 8 }, (_, i) => `\x1b[${from + i}m██\x1b[0m`).join('')
    const facts = ['', bold('bloodterm'), red('─────────'), fact('engine', 'vt, in Blood'), fact('drawing', term.painter === 'gpu' ? 'WebGPU' : 'page text'), fact('size', `${cols} × ${term.size.rows}`), fact('theme', term.theme.name ?? 'own'), fact('history', '10,000 rows'), '', swatches(30), swatches(90)]
    say(`\n${rows.map((r, i) => ` ${r}\x1b[${wide + 4}G${facts[i] ?? ''}\n`).join('')}\n`)
    say(wrapped('A terminal in a web page that also works with your fingers. The shell is only a toy, and nothing you type leaves this page.') + `Try ${bold('help')}, or tap a word below.\n\n`)
  }
  greet()
  editor.start()

  return {
    input: take,
    size() { if (program) program.size?.(); else if (!busy) editor.size() },
    // What it is doing: 'line' while one can type, 'program', or 'busy'.
    get state() { return program && !program.starting ? 'program' : busy ? 'busy' : 'line' },
    // What is typed so far.
    get line() { return editor.text },
    // Only programs that move have one.
    get tick() { return program?.tick },
    stop() { closed = true; program?.end(); term.write('\x1b[?2004l') },
    // The buttons under the terminal: [label, what a tap does].
    chips() {
      if (program) return (program.hints?.() ?? [['stop', '\x03']]).map(([label, keys]) => [label, () => take(keys)])
      if (busy) return []
      const text = editor.text
      if (!text.trim()) return [...TOUR.filter((t) => !tried.has(t)), ...TOUR.filter((t) => tried.has(t))].map((t) => [t, () => { editor.set(t); take('\r') }])
      const { from, options } = complete(text), whole = text.trim(), more = options.filter((o) => o !== text.slice(from)).slice(0, 12)
      return [[`run ${whole.length > 16 ? `${whole.slice(0, 15)}…` : whole}`, () => take('\r')], ...more.map((o) => [o, () => editor.set(text.slice(0, from) + o + (o.endsWith('/') ? '' : ' '))])]
    },
  }
}
