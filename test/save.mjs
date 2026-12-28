// A session that goes on: on a server without a page, in a browser that joins, and after a reload.
import { spawn, spawnSync } from 'node:child_process'
import { sleep } from './browser.mjs'
import { openHeadless } from '../web/headless.js'
const size = { cols: 60, rows: 12 }
export default async ({ open, ok, draw }) => {
  const said = [], quiet = await openHeadless(size), asked = await openHeadless({ ...size, onData: (b) => said.push(String.fromCharCode(...b)) })
  quiet.write('\x1b[c'); asked.write('\x1b[c')
  ok('without a page it answers only if asked to', said.length === 1 && said[0].startsWith('\x1b[?'), said)
  asked.close(); asked.close(); asked.write('x')
  // Packed into one file with inline.js there is no .wasm beside it.
  const alone = spawnSync(process.execPath, ['--input-type=module', '-e', `await import('./web/inline.js'); const { openHeadless } = await import('./web/headless.js'), { fromXterm } = await import('./web/theme.js')
    const t = await openHeadless({ cols: 20, rows: 3, wasm: 'file:///nowhere/bloodterm.wasm', theme: fromXterm({ background: '#123456' }) }); t.write('hello'); await new Promise((r) => setTimeout(r, 50)); console.log(t.size.cols)`], { cwd: new URL('..', import.meta.url).pathname })
  ok('with inline.js it needs no file', alone.status === 0 && String(alone.stdout).trim() === '20', String(alone.stderr).slice(-600))

  // A real shell, whose output the server's terminal gets, and the page's from when it joins.
  const shell = spawn('python3', [new URL('../demo/shell.py', import.meta.url).pathname, String(size.cols), String(size.rows)], { stdio: ['pipe', 'pipe', 'inherit', 'pipe'], env: { PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'C.UTF-8', PS1: '$ ' } })
  try {
    const { run, key, soon } = await open('/test/page.html', { width: 800, height: 600 })
    const send = (b) => run(`t.write(Uint8Array.from(atob('${Buffer.from(b).toString('base64')}'), (c) => c.charCodeAt(0)))`)
    let joined = false, order = Promise.resolve()
    shell.stdout.on('data', (b) => { quiet.write(b); if (joined) order = order.then(() => send(b)) })
    const until = async (what) => { for (let i = 0; i < 400 && !quiet.text().includes(what); i++) await sleep(10); return quiet.text().includes(what) }
    shell.stdin.write(`for i in $(seq 40); do printf '\\e[3%dmline %d\\e[0m\\n' $((i % 8)) $i; done\n`)
    await until('line 40')
    shell.stdin.write(`printf '\\e[?1049h\\e[H\\e[7mPRO''GRAM\\e[0m'; read -rsn1 k; printf '\\e[3;1Hgot %s' "<$k>"; read -rsn1; printf '\\e[?1049l'\n`)
    ok('a program runs full screen', await until('PROGRAM'))

    await run(`window.t = await open_('a', { painter: '${draw}', autofit: false, cols: 60, rows: 12, cursorStyle: 'bar' }); t.write('old\\x1b[c'); t.focus()`)
    const before = await run(`return t.heard('Data').length`)
    joined = true; await run(`t.restore(Uint8Array.from(atob('${Buffer.from(quiet.save()).toString('base64')}'), (c) => c.charCodeAt(0)))`)
    ok('who joins sees it', await run(`await t.debug.drawNow(); return t.debug.state().alt && t.debug.rowText(0).startsWith('PROGRAM') && !t.text().includes('old')`), await run('return t.text()'))
    ok('and nothing was said to it', await run(`return t.heard('Data').length`) === before)
    const press = async (k) => { await key(k); shell.stdin.write(await run(`return t.heard('Data').at(-1)`)) }
    await press('k')
    ok('the program goes on with what is typed', await soon(`t.text().includes('got <k>')`), await run('return t.text()'))
    await press('q')
    ok('it ends, and the shell with its history is there', await soon(`!t.debug.state().alt`) && await run(`const all = t.text(); return all.includes('line 1\\n') && all.includes('line 40')`), await run('return t.text()'))
    await press('w'); await until('$ w'); await soon(`t.text().trimEnd().endsWith('w')`)
    const here = await run('return btoa(String.fromCharCode(...t.save()))'), cursor = 'const s = t.debug.state(); return [s.cursorPlace, s.cursorCol, s.cursorShape].join()'
    // All but the head, which says whose cursor it is.
    const body = (b) => Buffer.from(b).toString('latin1').replace(/^.*?\x1b\\/s, '').replace(/\x1b\[\d q/, '')
    ok('both have the same in the end', body(Buffer.from(here, 'base64')) === body(quiet.save()) && await run('return t.text()') === quiet.text(), [await run('return t.text()'), quiet.text()])
    ok('with the cursor of its own', await run('return t.debug.state().cursorShape') === 2)

    // What still waits is saved too.
    const was = await run(`t.write('\\r\\n' + 'more '.repeat(200000) + 'end'); sessionStorage.setItem('was', new TextDecoder().decode(t.save())); ${cursor.replace('return', 'const c =')}; return [t.waiting, t.text(), c]`)
    ok('saving waits for no pause', was[0] === 0 && was[1].endsWith('end'), was[0])
    await run('setTimeout(() => location.reload())'); await sleep(50); await soon(`window.ready && !window.t`)
    await run(`window.t = await open_('a', { painter: '${draw}', autofit: false, cols: 60, rows: 12, cursorStyle: 'bar' }); t.write('more '.repeat(2e6)); t.restore(new TextEncoder().encode(sessionStorage.getItem('was')))`)
    ok('after a reload it is as it was', await run('return t.text()') === was[1] && (await run(cursor)).split(',')[1] === was[2].split(',')[1], [await run(cursor), was[2]])

    // A picture and where the cursor is after it, the size in dots, and colours.
    const asks = `\x1bPq#0${'~-'.repeat(20)}\x1b\\\x1b[6n\x1b[14t\x1b]11;?\x07\x1b]4;1;?\x07`, told = [], more = await openHeadless({ ...size, onData: (b) => told.push(String.fromCharCode(...b)) })
    const page = await run(`window.b = await open_('b', { painter: '${draw}', autofit: false, cols: 60, rows: 12, theme: { base: '#102030' } }); b.write(${JSON.stringify(asks)}); const { width, height } = b.cell; return { said: b.heard('Data').join(''), theme: b.theme, cell: { width: width * devicePixelRatio, height: height * devicePixelRatio } }`)
    const says = (text) => { told.length = 0; more.write(text); return told.join('') }
    ok('with the cell and theme of a page it answers as the page does', says(asks) !== page.said && (more.setOptions({ cell: page.cell, theme: page.theme }), says(`\x1bc${asks}`)) === page.said, [told.join(''), page.said])
    more.write('\x1b]11;#abcdef\x07'); more.setOptions({ theme: undefined })
    ok('another theme leaves the colours a program chose', says('\x1b]11;?\x07').includes('abab/cdcd/efef') && says('\x1b]4;1;?\x07').includes('ffff/4d4d/6161'), told)
    more.close()
  } finally { shell.kill(); quiet.close() }
}
