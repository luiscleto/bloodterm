// The demo on a desktop: mouse, keys, a live shell and who can reach it, and losing the graphics card.
// node test/desk.mjs gpu|rows
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { request } from 'node:http'
import { browse, sleep } from './browser.mjs'
// Below the ports that the system gives to outgoing connections.
const draw = process.argv[2] ?? 'gpu', port = 20000 + process.pid % 12000
let bad = 0
const ok = (what, yes, more = '') => { console.log(`${yes ? 'ok ' : 'BAD'} ${draw} ${what}${yes ? '' : `  ${JSON.stringify(more)}`}`); if (!yes) bad++ }
const server = spawn('node', [new URL('../demo/serve.mjs', import.meta.url).pathname, String(port), '--shell'], { stdio: ['ignore', 'pipe', 'inherit'] })
const url = await new Promise((r) => server.stdout.once('data', (d) => r(String(d).trim())))
const folders = () => readdirSync(tmpdir()).filter((f) => f.startsWith('bloodterm-')).length, had = folders()
const ask = (path, host = `127.0.0.1:${port}`) => new Promise((r) => request({ port, host: '127.0.0.1', path, headers: { host } }, (res) => { r(res.statusCode); res.destroy() }).end())
const b = await browse(`${url}&draw=${draw}`, { width: 1000, height: 600, gpu: true })
const { run, until, mouse, key } = b
const screen = () => run(`const s = term.debug.state(); return Array.from({ length: s.rows }, (_, i) => term.debug.rowText(i)).join('\\n')`)
const has = async (text, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await screen()).includes(text)) return true; await sleep(40) } return false }
try {
  ok('without the key there is no shell', await ask('/shell?key=x&cols=80&rows=24') === 403 && await ask('/shell?cols=80&rows=24') === 403)
  ok('another name for this computer gets nothing', await ask('/demo/', 'evil.example') === 403)
  ok('files outside the demo stay private', await ask('/demo/../.git/config') === 404 && await ask('/build.sh') === 404 && await ask('/demo/%2e%2e/workspace.blood') === 404)
  await until('window.ready')
  ok('the shell answers', await has('demo'), await screen())
  await run('term.focus()')
  const type = async (t) => { await b.cmd('Input.insertText', { text: t }); await key('Enter', 'Enter', 13) }
  await type('echo $((6*7)) 日本 && stty size && pwd')
  ok('typing works, with the right size', await has('42 日本') && await has(await run('return `${term.size.rows} ${term.size.cols}`')), await screen())
  await type('sleep 60'); await sleep(200)
  await key('c', 'KeyC', 67, 2)
  ok('Ctrl+C stops a program', await has('^C'))
  await b.cmd('Emulation.setDeviceMetricsOverride', { width: 760, height: 500, deviceScaleFactor: 1, mobile: false }); await sleep(300)
  await type('stty size')
  ok('a new size reaches the shell', await has(await run('return `${term.size.rows} ${term.size.cols}`')), await screen())

  await run(`const e = document.getElementById('sample'); e.value = 'line'; e.onchange()`); await sleep(300)
  await run(`term.write('\\r\\n\\r\\none two/three four\\r\\nfive six'); window.copied = []; navigator.clipboard.writeText = async (t) => { copied.push(t) }`); await sleep(200)
  const c = await run(`const r = term.debug.pane.getBoundingClientRect(), s = term.debug.state(), h = parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h')), w = parseFloat(document.querySelector('.bt-cursor').style.width); return { x: r.x + parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-pad-x')), y: r.y, w, h, row: s.cursorPlace - 1 }`)
  const px = (row, col) => [c.x + (col + 0.5) * c.w, c.y + (c.row + row + 0.5) * c.h]
  await mouse('mousePressed', ...px(0, 4)); await mouse('mouseMoved', ...px(0, 8)); await mouse('mouseMoved', ...px(1, 3)); await mouse('mouseReleased', ...px(1, 3))
  ok('dragging selects', await run('return term.selection()') === 'two/three four\nfive', await run('return term.selection()'))
  await key('C', 'KeyC', 67, 10); await sleep(100)
  ok('Ctrl+Shift+C copies', JSON.stringify(await run('return copied')) === '["two/three four\\nfive"]', await run('return copied'))
  ok('a mouse gets no handles', await run(`return document.querySelector('.bt-handle').hidden`))
  await mouse('mousePressed', ...px(0, 6)); await mouse('mouseReleased', ...px(0, 6)); await mouse('mousePressed', ...px(0, 6), { clickCount: 2 }); await mouse('mouseReleased', ...px(0, 6), { clickCount: 2 })
  ok('a double click selects a word', await run('return term.selection()') === 'two/three', await run('return term.selection()'))
  await mouse('mousePressed', ...px(0, 6), { clickCount: 3 }); await mouse('mouseReleased', ...px(0, 6), { clickCount: 3 })
  ok('a triple click selects a line', await run('return term.selection()') === 'one two/three four', await run('return term.selection()'))
  await run(`term.write('\\x1b[?1000h\\x1b[?1006h')`); await sleep(100)
  await mouse('mousePressed', ...px(0, 6)); await mouse('mouseReleased', ...px(0, 6)); await sleep(200)
  ok('a program that asks gets the clicks', (await screen()).includes(`[<0;7;${c.row + 1}`) || /<0;7;\d+/.test(await screen()), await screen())
  await run(`const e = document.getElementById('sample'); e.value = 'log'; e.onchange()`); await sleep(400)
  const s0 = await run('return term.debug.pane.scrollTop')
  await b.cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 300, deltaX: 0, deltaY: -400 }); await sleep(400)
  ok('the wheel scrolls', s0 - await run('return term.debug.pane.scrollTop') > 200)
  if (draw === 'gpu') {
    const t = await (await fetch(`http://127.0.0.1:${b.port}/json/version`)).json(), w = new WebSocket(t.webSocketDebuggerUrl)
    await new Promise((r) => { w.onopen = r }); w.send(JSON.stringify({ id: 1, method: 'Browser.crashGpuProcess' })); await sleep(2500); w.close()
    ok('it draws again after the graphics process ended', await run(`const n = term.debug.stats.draws; term.write('x'); await new Promise((r) => setTimeout(r, 300)); return term.debug.stats.draws > n && !!term.painter && (term.painter !== 'gpu' || !!document.querySelector('.bt-canvas'))`), b.logs.slice(-4))
    console.log('   then drawing with', await run('return term.painter'))
  }
  ok('nothing went wrong on the page', !b.logs.some((l) => /THROWN/.test(l)), b.logs.slice(0, 4))
} catch (e) { ok(String(e).slice(0, 500), false, b.logs.slice(0, 4)) } finally { await b.close(); await sleep(400); server.kill(); await new Promise((r) => server.on('exit', r)) }
ok('the throwaway folder is gone', folders() === had, { now: folders(), had })
console.log(bad ? `${bad} BAD` : `all right with ${draw}`)
process.exit(bad ? 1 : 0)
