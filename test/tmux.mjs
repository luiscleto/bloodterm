// tmux's control mode with a real tmux, on sockets of its own: at a desk, on a phone, and what only looks like tmux.
// TMUX_BIN=/some/where/bin/tmux tests another one than the installed.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { CTRL, sleep } from './browser.mjs'
import { openHeadless } from '../web/headless.js'

const OTHER = process.env.TMUX_BIN && dirname(process.env.TMUX_BIN)
if (OTHER) process.env.PATH = OTHER + delimiter + process.env.PATH
const SHELL = "env TERM=tmux-256color PS1='$ ' bash --norc --noprofile"
const startTmux = (name) => {
  const env = { ...process.env, LANG: 'C.UTF-8', TMUX: '' }, cwd = mkdtempSync(join(tmpdir(), 'bloodterm-tmux-'))
  const tm = (...words) => execFileSync('tmux', ['-L', name, '-f', '/dev/null', ...words], { encoding: 'utf8', env, cwd, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd()
  tm('new', '-d', '-s', 't', '-x', '90', '-y', '20', SHELL)
  tm('set', '-g', 'default-command', SHELL)
  const end = () => { process.off('exit', end); try { tm('kill-server') } catch { /* it is gone already */ } rmSync(`/tmp/tmux-${userInfo().uid}/${name}`, { force: true }); rmSync(cwd, { recursive: true, force: true }) }
  process.once('exit', end)
  return Object.assign(tm, { end, id: name, cwd })
}
const soon = async (is, ms = 5000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(40)) if (await is()) return true; return false }

export default async ({ open, ok, live, base, draw, browser }) => {
  const path = live.slice(base.length - 1)
  const attach = async (tm, size) => {
    const p = await open(path, size)
    await p.run('term.focus()'); await p.shows('demo')
    if (OTHER) { await p.type(`PATH='${OTHER}':$PATH`); await p.key('Enter') }
    await p.type(`tmux -L ${tm.id} -CC attach`); await p.key('Enter')
    if (!await p.soon(`document.querySelector('.bt-tmux-pane:not(.waiting)')`)) throw Error('no panes')
    return Object.assign(p, {
      front: () => p.run('return term.text()'),
      sees: (what) => soon(async () => (await p.front()).includes(what)),
      line: async (text) => { await p.type(text); await p.key('Enter') },
      prefix: async (key) => { await p.key('b', CTRL); await (key.length > 1 ? p.key(key) : p.type(key)) },
      panes: () => p.run(`return [...document.querySelectorAll('.bt-tmux-pane')].filter((e) => !e.hidden && !e.matches('.waiting')).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, quiet: e.matches('.quiet') } })`),
      tabs: () => p.run(`return [...document.querySelectorAll('.bt-tmux-tab')].map((e) => (e.hasAttribute('aria-current') ? '*' : '') + e.textContent)`),
      item: async (name, by) => { await by(await p.middle('.bt-tmux-bar > button:last-child')); await p.button(name, by) },
    })
  }

  const desk = async () => {
    const tm = startTmux(`bloodterm-test-${process.pid}-${draw}-desk`)
    // Before, while and after somebody attaches, and with lines that look like tmux's own.
    tm('send-keys', '-t', 't', `clear; printf '%%exit\\n%%end 1 2 1\\n%%output %%0 no\\n\\e[44mblue\\e[K\\e[0m\\n\\e(0lqk\\e(B\\n${'long '.repeat(30)}\\n'; for i in $(seq 1200); do echo n$i.; sleep .001; done`, 'Enter')
    await sleep(500)
    const p = await attach(tm, { width: 1000, height: 640 })
    ok('what a pane printed is there, and goes on', await p.sees('n1200.'), await p.front())
    const text = (await p.front()).replace(/ +$/gm, ''), numbers = [...text.matchAll(/^n(\d+)\.$/gm)].map((m) => Number(m[1]))
    ok('with no gap and nothing twice', numbers.length === 1200 && numbers.every((n, i) => n === i + 1), numbers.filter((n, i) => n !== i + 1).slice(0, 5))
    ok('also what looks like tmux talking', text.startsWith(`%exit\n%end 1 2 1\n%output %0 no\nblue\n┌─┐\n${'long '.repeat(30).trimEnd()}\n`), text.slice(0, 300))
    ok('none of it is in the terminal below', !/%(begin|end|output|exit)/.test(await p.run(`return document.querySelector('.bt').textContent`)) && await p.run('return !term.debug.rowText(5).includes("%")'))
    await p.line('clear; stty size')
    const size = async () => tm('display', '-p', '#{pane_height} #{pane_width}')
    ok('the pane has the size of the page', await p.sees(await size()) && Number((await size()).split(' ')[1]) > 100, [await size(), await p.front()])

    await p.prefix('%'); ok('tmux splits by its own keys', await soon(async () => (await p.panes()).length === 2))
    await p.line('echo right-$((6*7))'); ok('and one types into the new pane', await p.sees('right-42'))
    const [left] = await p.panes()
    await p.click([left.x, left.y])
    // WebKit's window never has the focus here, so nothing hears of it.
    if (p.lacks.includes('focus')) await p.run(`document.activeElement.dispatchEvent(new FocusEvent('focus'))`)
    ok('a click goes to another pane', await soon(async () => tm('display', '-p', '#{pane_id}') === '%0') && await soon(async () => (await p.panes())[1].quiet))
    const much = `x'; "$(date)" #{pane_id} é日👩‍💻 \\ ~ ${'0123456789'.repeat(400)}`
    await p.line('clear; echo go-$((1+1)); cat > said'); await p.sees('go-2'); await p.run(`term.paste(${JSON.stringify(`${much}\nsecond ; kill-server`)})`); await p.key('Enter'); await p.key('d', CTRL)
    await p.line('clear; md5sum < said')
    const sum = execFileSync('md5sum', { input: `${much}\nsecond ; kill-server\n`, encoding: 'utf8' }).slice(0, 32)
    ok('a long paste arrives as it was', await p.sees(sum), await p.front())
    tm('resize-pane', '-t', '%0', '-x', '30')
    ok('a size changed elsewhere is taken over', await soon(async () => (await p.panes())[0]?.width < 300))
    // tmux tells programs of a new size only after a moment.
    await sleep(600); await p.line('clear; printf "\\e[99Cx\\n"; stty size')
    ok('by the text too', await soon(async () => /^ {29}x\n\d+ 30\n/.test(await p.front())), await p.front())
    // As an editor does, which wants to tell Ctrl-B from others.
    await p.line(`clear; printf '\\e[>4;2m'; echo told-$((1+1))`); await p.sees('told-2')
    await p.prefix('z'); ok('zooming shows one pane', await soon(async () => (await p.panes()).length === 1)); await p.prefix('z')
    await p.line(`printf '\\e[>4;0m'`)

    // Its pane comes only while its name is being typed.
    await p.run(`const write = term.write, late = []; term.write = (b) => { if (document.querySelectorAll('.bt-tmux-tab').length < 2) write(b); else late.push(b) }; window.go = () => { term.write = write; late.forEach((b) => write(b)) }`)
    await p.click(await p.middle('.bt-tmux-add')); ok('a new window is a new tab', await soon(async () => (await p.tabs())[1]?.[0] === '*'), await p.tabs())
    const name = `a'; kill-server #(touch hacked) #{pid} $(touch hacked) "`
    await p.prefix(','); await p.soon(`document.activeElement.matches('.bt-tmux-name')`); await p.run('go()'); await p.soon(`document.querySelectorAll('.bt-tmux-pane:not([hidden]):not(.waiting)').length === 1`); await p.type(name); await p.key('Enter')
    ok('a name is only a name', await soon(async () => (await p.tabs())[1] === `*${name}`) && tm('display', '-p', '#{window_name}') === name, [await p.tabs(), tm('display', '-p', '#{window_name}')])
    await p.line('clear; ls hacked ~/hacked; echo done'); ok('and runs nothing', await p.sees('done') && !/^\S*hacked$/m.test(await p.front()), await p.front())
    await p.key('b', CTRL); await p.type('&'); await sleep(200); ok('closing asks first', (await p.tabs()).length === 2)
    // Chromium presses a button only if the character comes with the key.
    await p.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
    ok('then the window goes, and the one before is back', await soon(async () => (await p.tabs()).length === 1 && (await p.panes()).length === 2), await p.tabs())

    // Fetched anew, as after tmux had to wait for a slow page. Asked for, an older tmux says so only in its answer.
    const anew = async () => { await p.run(`shell.input("refresh-client -A '%0:pause'\\n")`); await sleep(300); await p.run(`term.write('%pause %0\\r\\n')`); await sleep(300) }
    // Row 5 wraps into one that was erased since. Rows 3 and 7 are blue to their end.
    await p.line(`clear; printf "\\e[?1049h\\e[?1h\\e[?2004h\\e[5H${'x'.repeat(35)}\\e[6;1H\\e[5X\\e[44m\\e[7Hbelow\\e[K\\e[3;5Hfull\\e[K\\e[m\\e[3;9H"; read; echo and more; cat -v`); await p.sees('full'); await anew()
    ok('a pane that tmux paused is fetched again', /^\n\n    full\n\nx{30}\n{1,2}below$/.test((await p.front()).replace(/ +$/gm, '').trimEnd()), await p.front())
    const looks = []
    for (const row of [3, 6, 7]) looks.push((await p.colour(await p.run(`const r = document.querySelector('.bt-tmux-pane:not([hidden]):not(.quiet)').getBoundingClientRect(); return [r.right - 40, r.y + ${row} * term.cell.height]`)))[2] > 120)
    // tmux 3.3 doesn't tell of a background behind the last character.
    ok('with its colours, in the same rows', String(looks) === (/ 3\.3/.test(tm('-V')) ? 'false,false,false' : 'true,false,true'), looks)
    await p.run(`term.setOptions({ onTmux: (e) => { if (e.text === '%pane-mode-changed %0') window.inMode = true } })`)
    tm('copy-mode', '-t', '%0'); ok('the page hears of it too', await p.soon('window.inMode'))
    await p.key('ArrowUp'); ok("with its program's modes", await soon(() => tm('capture-pane', '-p', '-t', '%0').includes('^[OA')), tm('capture-pane', '-p', '-t', '%0'))
    await p.key('Enter'); ok('and goes on', await p.sees('and more'), await p.front())
    await anew(); await p.run(`term.paste('one\\ntwo')`); ok('what is pasted is marked for a program that wants it', await p.sees('^[[200~one'), await p.front()); await p.key('Enter'); await p.key('d', CTRL)

    await p.item('Detach', p.click)
    ok('detaching gives the terminal back', await p.soon(`!document.querySelector('.bt-tmux')`) && await p.soon(`document.activeElement.matches('.bt-typing')`))
    await p.line('echo back-$((6*7))'); ok('and one can type in it', await p.shows('back-42') && !/%(begin|exit)/.test(await p.text()), await p.text())
    ok('tmux lives on', tm('list-panes', '-a').split('\n').length === 2)
    tm.end()
  }

  const phone = async () => {
    const tm = startTmux(`bloodterm-test-${process.pid}-${draw}-phone`)
    tm('split-window', '-h', '-t', 't'); tm('send-keys', '-t', '%0', 'echo pane-$((1+0))', 'Enter'); tm('send-keys', '-t', '%1', 'echo pane-$((1+1))', 'Enter')
    // Somebody at a desk is there first.
    const other = spawn('python3', ['-c', 'import pty,sys; pty.spawn(sys.argv[1:])', 'tmux', '-L', tm.id, 'attach'], { stdio: ['pipe', 'ignore', 'ignore'], env: { ...process.env, TERM: 'xterm-256color', TMUX: '' } })
    process.once('exit', () => other.kill())
    await soon(() => tm('list-clients') !== '')
    const layout = () => tm('display', '-p', '-t', 't', '#{window_width} #{window_zoomed_flag} #{pane_id}'), was = layout(), wide = () => p.run('return document.documentElement.scrollWidth <= innerWidth')
    const p = await attach(tm, { width: 390, height: 700, scale: 2, touch: true })
    ok('a phone shows one pane', await p.sees('pane-2') && (await p.panes()).length === 1 && await wide())
    await sleep(300); ok('and changes nothing for somebody at a desk', layout() === was, [was, layout()])
    tm('detach-client', '-t', tm('list-clients', '-F', '#{client_control_mode} #{client_name}').match(/^0 (.*)$/m)[1])
    ok('alone, the pane gets the whole screen', await soon(async () => /^\d+ 1 %1$/.test(layout()) && parseInt(layout()) < 60), layout())
    await sleep(600); await p.line('stty size'); ok('and types at that size', await p.sees(tm('display', '-p', '-t', 't', '#{pane_height} #{pane_width}')), await p.front())
    const at = await p.middle('.bt-tmux-other'), tall = await p.run(`const r = document.querySelector('.bt-tmux-other').getBoundingClientRect(); return Math.min(r.width, r.height)`)
    await p.tap(at); ok('a tap goes to the next pane, with the keyboard open', tall >= 43 && await p.sees('pane-1') && await p.soon(`document.activeElement.matches('.bt-typing') && document.activeElement.closest('.bt-tmux')`), tall)
    await p.run('term.key("ArrowUp")'); ok('buttons of the page reach it', await soon(async () => /\$ echo pane-\S+\s*$/.test(await p.front())), await p.front())
    await p.item('Detach', p.tap); await p.soon(`!document.querySelector('.bt-tmux')`)
    ok('the zoom goes with the phone', tm('display', '-p', '-t', 't', '#{window_zoomed_flag}[#{@bloodterm-zoomed}]') === '0[]')
    await sleep(200); ok('and nothing more is said, to a shell by then', !/not found|resize-pane|list-windows/.test(await p.text()), await p.text())
    // As after a phone that lost its connection.
    tm('resize-pane', '-Z', '-t', 't'); tm('set', '-w', '-t', 't', '@bloodterm-zoomed', '1')
    await attach(tm, { width: 1000, height: 640 })
    ok('what a phone left zoomed is undone at a desk', await soon(() => tm('display', '-p', '-t', 't', '#{window_zoomed_flag}[#{@bloodterm-zoomed}]') === '0[]'))
    tm.end()
  }

  const strangers = async () => {
    const START = '\\x1bP1000p%begin 1 1 0\\r\\n%end 1 1 0\\r\\n%session-changed $0 x\\r\\n'
    // Any file can start control mode, also from inside a title. Without a view for it that means nothing.
    const p = await open('/', { width: 800, height: 500 }); await p.shows('help')
    await p.run(`window.sent = []; term.setOptions({ onData: (b) => sent.push(new TextDecoder().decode(b)) }); term.focus(); window.had = document.activeElement; term.write('\\x1b]0;t\\x1bP1000p%begin 1 2 1\\n\\x07'); term.write('\\x1b[0mstill here\\r\\n')`)
    await p.type('ls'); await p.key('Enter'); await p.key('c', CTRL)
    ok('a file that says it is tmux changes nothing', (await p.run(`return sent.join('')`)) === 'ls\r\x03' && (await p.text()).includes('still here') && await p.run('return document.activeElement === had'), await p.run('return sent'))

    // With a view for it, one that never goes on is given up.
    const r = await open(path, { width: 800, height: 500 }); await r.shows('demo'); await r.run('term.focus()')
    const stuck = (async () => { await r.type(`printf '\\033P1000p%%begin 1 2 1\\n'`); await r.key('Enter'); await sleep(9500); await r.type('echo al""ive'); await r.key('Enter'); ok('an answer without an end is given up', await r.soon(`term.text().includes('\\nalive')`), await r.text()) })()

    // A file can say that it is tmux. Whatever is sent then lands in a shell.
    const q = await open(path, { width: 800, height: 500 }), layout = 'b25d,80x24,0,0,0'
    const list = (layout, name) => `@0 1 %0 0 1 ${layout} ${layout} ${name}`
    // The shell must not say a word now, as that would end it.
    await q.shows('demo'); await q.run(`shell.input('exec sleep 99\\n')`); await q.shows('sleep 99'); await sleep(200)
    await q.run(`window.sent = []; term.setOptions({ onData: (b) => sent.push(new TextDecoder().decode(b)) }); window.answer = (...texts) => { for (const t of texts) term.write('%begin 1 9 1\\r\\n' + t + '\\r\\n%end 1 9 1\\r\\n') }; term.write('${START}'); answer('not for this page', sent[0].match(/bloodterm-[\\d-]+/)[0] + ' $0', '', 'C-b', '')`)
    for (const bad of ['b25d,99999x24,0,0,0', 'b25d,80x24,0,0{800x24,0,0,0}', 'b25d,80x24,0,0', "x;kill-server"]) { await q.run(`answer(${JSON.stringify(list(bad, 'n'))}); term.write('%window-add @1\\r\\n')`) }
    ok('a layout that makes no sense is left out', await q.run(`return document.querySelectorAll('.bt-tmux-tab, .bt-tmux-pane').length`) === 0)
    await q.run(`answer(${JSON.stringify(list(layout, '<img src=x onerror=alert(1)>; $(id) `id`'))})`)
    ok('a name is text', await q.soon(`document.querySelector('.bt-tmux-tab')?.textContent.startsWith('<img')`))
    await q.run(`term.write("%__proto__ x\\r\\n" + "%session-changed $1 y\\r\\n%pause %0\\r\\n".repeat(500) + "%session-window-changed $1\\r\\n%window-pane-changed @0 %1;id\\r\\n%pane-mode-changed %0;id\\r\\n%pause %0\\r\\n%layout-change @0 x y z\\r\\n%output %0 x\\r\\n")`); await sleep(200)
    const lines = (await q.run('return sent')).join('')
    ok('and only little, however much is claimed', lines.split('\n').length < 20, lines.split('\n').length)
    ok('what is sent holds nothing that came from outside', lines.length > 0 && !/\$\(|`|;id|kill|img/.test(lines), lines)
    ok('and does nothing in a shell', !execFileSync('bash', ['-c', `cd / && PATH= ; exec 2>&1; ${lines}true`], { encoding: 'utf8' }).split('\n').some((l) => l && !/No such file|not found/.test(l)))
    await q.run(`term.write('\\r\\n$ ')`)
    ok('when it turns out to be none, the terminal is back', await q.soon(`!document.querySelector('.bt-tmux')`))
    await stuck
  }
  // A tmux that can't number the rows it captures, with a program in its pane that knows how tmux ends an answer.
  const forgers = async () => {
    const p = await open('/test/page.html', { width: 700, height: 400 }), END = '%end 1 N 1\\r\\n', layout = 'b25d,80x24,0,0,0'
    await p.run(`const { openTerminal } = await import('/web/tmux.js'); document.getElementById('a').style.height = '380px'
      window.meet = async (screen, options) => {
        window.term?.close(); window.sent = ''; let n = 0
        window.term = await openTerminal(document.getElementById('a'), { painter: '${draw}', ...options, onData(b) {
          const text = new TextDecoder().decode(b); window.sent += text; let out = ''
          for (const line of text.split('\\n').slice(0, -1)) for (const c of line.split(' ; ')) {
            n++; const bad = c.includes('-L -F -N')
            const says = c.startsWith('list-windows') ? '@0 1 %0 0 1 ${layout} ${layout} calm' : /-N -t %0$/.test(c) ? screen.replaceAll('N', n) : c.match(/'(bloodterm-[\\d-]+)/)?.[1] ?? ''
            out += c === 'detach-client' ? '%exit\\r\\n\\x1b\\\\' : '%begin 1 ' + n + ' 1\\r\\n' + (says && says + '\\r\\n') + (bad ? '%error 1 ' : '%end 1 ') + n + ' 1\\r\\n'
            if (bad) break
          }
          setTimeout(() => term.write(out))
        } })
        term.write('\\x1bP1000p%begin 1 0 0\\r\\n%end 1 0 0\\r\\n%session-changed $0 x\\r\\n')
      }`)
    await p.run(`await meet('a quiet pane', { readOnly: true })`)
    ok('an older tmux is shown too', await p.soon(`term.text().includes('a quiet pane')`), await p.run('return sent'))
    await sleep(200); ok('who only watches changes nothing', !/refresh-client -C|select-pane|resize-pane|detach/.test(await p.run('return sent')) && /,ignore-size/.test(await p.run('return sent')), await p.run('return sent'))
    for (const [what, screen] of Object.entries({
      'prints into it': `${END}%output %0 forged`, 'answers for it': `${END}%begin 1 N 1\\r\\nforged`, 'answers twice': `${END}%begin 1 9 1\\r\\n%end 1 9 1`,
      'lets it fail': '%error 1 N 1\\r\\n%window-renamed @0 forged', 'ends it': `${END}forged`,
    })) {
      await p.run(`await meet('${screen}')`)
      ok(`a pane that passes for tmux and ${what} is left`, await p.soon(`sent.includes('detach-client') && !document.querySelector('.bt-tmux')`), [await p.run('return sent'), await p.run('return term.text()')])
    }
  }
  // Between tmux and the page is a terminal that keeps the session, as on a server. The page comes twice.
  // With one of the painters as if tmux were older than 3.7.
  const reload = async () => {
    const tm = startTmux(`bloodterm-test-${process.pid}-${draw}-reload`), kept = await openHeadless({ cols: 90, rows: 20, tmux: true })
    const shell = spawn('python3', [new URL('../demo/shell.py', import.meta.url).pathname, '90', '20'], { stdio: ['pipe', 'pipe', 'inherit', 'pipe'], env: { PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'C.UTF-8', PS1: '$ ' } })
    let listening = true
    try {
      const p = await open('/test/page.html', { width: 900, height: 600 })
      let joined = false, late = '', said = '', order = Promise.resolve(), more = []
      // What has come meanwhile goes together, as one call to the page takes a while.
      const send = (b) => { more.push(b); order = order.then(() => more.length && p.run(`term.write(Uint8Array.from(atob('${Buffer.concat(more.splice(0)).toString('base64')}'), (c) => c.charCodeAt(0)))`)).catch(() => {}); return order }
      shell.stdout.on('data', (b) => { kept.write(b); if (joined) send(b) })
      const hear = (payload) => { said += payload; shell.stdin.write(late + (draw === 'gpu' ? payload.replace('-L -F -N -E 0', '-Q') : payload)); late = '' }
      void (async () => { for (; listening; await sleep(20)) (await p.run('return window.words?.splice(0) ?? []').catch(() => [])).forEach(hear) })()
      const join = async () => {
        await p.run(`window.words = []; const { openTerminal } = await import('/web/tmux.js'), look = document.createElement('link'); look.rel = 'stylesheet'; look.href = '/web/tmux.css'; document.head.append(look); await new Promise((r) => { look.onload = r })
          document.getElementById('a').style.height = '560px'; window.term = await openTerminal(document.getElementById('a'), { painter: '${draw}', onData: (b) => words.push(new TextDecoder().decode(b)) }); term.focus()`)
        joined = true; await p.run(`term.restore(Uint8Array.from(atob('${Buffer.from(kept.save()).toString('base64')}'), (c) => c.charCodeAt(0)))`)
      }
      const sees = (what) => soon(async () => (await p.run('return term.text()')).includes(what), 15000), shown = `document.querySelector('.bt-tmux-pane:not(.waiting)')`
      await join(); shell.stdin.write(`tmux -L ${tm.id} -CC attach\n`)
      ok('the first page shows tmux', await p.soon(shown))
      tm('split-window', '-h', '-t', 't'); await p.soon(`document.querySelectorAll('.bt-tmux-pane:not(.waiting)').length === 2`)
      tm('send-keys', '-t', 't', 'clear; for i in $(seq 1500); do echo n$i.; sleep .001; done', 'Enter'); await sleep(300)

      joined = false; await p.run('setTimeout(() => location.reload())'); await sleep(50); await p.soon('window.ready && !window.term')
      // What the page asked last is answered only when the next one is there and has asked something itself.
      late = "refresh-client -f ignore-size\nlist-windows\nno-such-command\nselect-pane -t %9 ; list-panes\n"; said = ''
      await p.cmd('Emulation.setDeviceMetricsOverride', { width: 1100, height: 600, deviceScaleFactor: 1, mobile: false })
      await join(); ok('the next one too, though nothing tells it to start', await p.soon(shown) && late === '', said.slice(0, 300))
      ok('with both panes, in one tab', await p.soon(`document.querySelectorAll('.bt-tmux-pane:not(.waiting)').length === 2 && document.querySelectorAll('.bt-tmux-tab').length === 1`))
      ok('and all that was printed meanwhile', await sees('n1500.'), (await p.run('return term.text()')).slice(-200))
      const numbers = [...(await p.run('return term.text()')).matchAll(/^n(\d+)\.$/gm)].map((m) => Number(m[1]))
      ok('without a gap', numbers.length === 1500 && numbers.every((n, i) => n === i + 1), [numbers.length, numbers.find((n, i) => n !== i + 1)])
      const flags = () => tm('list-clients', '-F', '#{window_width} #{client_flags}')
      ok('its size counts', await soon(() => parseInt(flags()) > 110 && !flags().includes('ignore-size')), flags())
      await p.type('echo here-$((6*7))'); await p.key('Enter'); ok('and one can type', await sees('here-42'), await p.run('return term.text(5)'))
      joined = false; await p.run('term.close()'); await sleep(200)
      ok('closing the terminal leaves tmux as it is', flags() !== '', flags())
      await join(); ok('for the next one', await p.soon(shown) && await sees('here-42'), await p.run('return term.text(5)'))
      await p.key('b', CTRL); await p.type('d'); ok('and detach', await p.soon(`!document.querySelector('.bt-tmux')`) && await sees('$ tmux'), await p.run('return term.text()'))
      ok('with nothing left over', !/bloodterm-\d|not found|unknown command/.test(await p.run('return term.text()')), await p.run('return term.text()'))
    } finally { listening = false; shell.kill(); kept.close(); tm.end() }
  }

  // Pictures that programs send past tmux: placeholders in its rows show where they go. Once as tmux draws them itself, once in control mode.
  const pictured = async () => {
    const tm = startTmux(`bloodterm-test-${process.pid}-${draw}-pictured`), past = (s) => `\\ePtmux;${s.replaceAll('\\e', '\\e\\e')}\\e\\\\`
    // Before 3.3 there was no such option, and all went through.
    tm('set', '-gq', 'allow-passthrough', 'on')
    const dots = Buffer.from(Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? [255, 0, 0] : [0, 0, 255])).flat()).toString('base64')
    // 4 by 2 cells, each with its row and column.
    const marks = ['\u0305', '\u030d', '\u030e', '\u0310'], row = (y) => marks.map((x) => `\u{10eeee}${marks[y]}${x}`).join('')
    writeFileSync(join(tm.cwd, 'show'), `printf '${past(`\\e_Ga=T,U=1,q=2,f=24,s=8,v=8,i=77,c=4,r=2;${dots}\\e\\\\`)}'\nprintf '\\e[2J\\e[H\\e[38;5;77m${row(0)}\\e[m|\\n\\e[38;5;77m${row(1)}\\e[m|\\e[1;2HX\\e[3;1Hshown\\n'\n`)
    // An X lies on the second cell. So there are three pieces: one cell, two, and the whole second row.
    const seen = (p) => p.run(`const all = [...document.querySelectorAll('.bt-pictures canvas')].filter((c) => c.offsetParent), one = Math.min(...all.map((c) => c.offsetWidth))
      const hue = (c, x) => { const [r, , b] = c.getContext('2d').getImageData(x * (c.width - 1), c.height / 2, 1, 1).data; return r > 200 ? 'red' : b > 200 ? 'blue' : '-' }
      return all.map((c) => Math.round(c.offsetWidth / one) + hue(c, .2) + hue(c, .8)).sort().join()`)
    const right = (p) => soon(async () => await seen(p) === '1redred,2blueblue,4redblue')
    const plain = await open(path, { width: 900, height: 500 })
    await plain.run('term.focus()'); await plain.shows('demo')
    if (OTHER) { await plain.type(`PATH='${OTHER}':$PATH`); await plain.key('Enter') }
    await plain.type(`tmux -L ${tm.id} attach`); await plain.key('Enter'); await plain.shows('$')
    await soon(() => tm('list-clients') !== ''); tm('send-keys', '-t', 't', '. ./show', 'Enter'); await plain.shows('shown')
    ok('a picture sent past tmux is drawn where its placeholders are', await right(plain), [await seen(plain), await plain.text()])
    tm('detach-client')

    const p = await attach(tm, { width: 900, height: 500 })
    ok('who comes later sees no strange signs', await p.sees('shown') && await seen(p) === '' && !/[\u{10eeee}\u0305]/u.test(await p.front() + await p.run('return term.html()')), await p.front())
    tm('send-keys', '-t', 't', 'clear; . ./show', 'Enter')
    ok('in control mode it is drawn too', await right(p), [await seen(p), await p.front()])
    tm.end()
  }

  // One that breaks off doesn't hide what the others find.
  await Promise.all([strangers, forgers, ...(haveTmux() ? [desk, ...(browser.lacks?.includes('touch') ? [] : [phone]), reload, pictured] : [])].map((part) => part().catch((e) => ok(`${part.name} broke off`, false, String(e.stack)))))
}
const haveTmux = () => { try { execFileSync('tmux', ['-V']); return true } catch { console.log('    tmux: not installed, left out'); return false } }
