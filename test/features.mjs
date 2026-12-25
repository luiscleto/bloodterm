// Links, search, pictures, prompts, the clipboard and what programs tell the host.
// node test/features.mjs URL gpu|rows
import { inflateSync } from 'node:zlib'
import { browse, sleep } from './browser.mjs'
const [, , base = 'http://127.0.0.1:8790/demo/', draw = 'gpu'] = process.argv
let bad = 0
const ok = (what, yes, more = '') => { console.log(`${yes ? 'ok ' : 'BAD'} ${draw} ${what}${yes ? '' : `  ${JSON.stringify(more)}`}`); if (!yes) bad++ }
const b = await browse(`${base}?draw=${draw}&show=extras&theme=Blood%20Dark`, { width: 900, height: 640, gpu: true })
const { run, until, mouse, key } = b
const show = async (s) => { await run(`const e = document.getElementById('sample'); e.value = '${s}'; e.onchange()`); await sleep(400) }
const cell = (row, col) => run(`const r = term.debug.pane.getBoundingClientRect(), h = parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h')), w = parseFloat(document.querySelector('.bt-cursor').style.width); return [r.x + parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-pad-x')) + (${col} + 0.5) * w, r.y + (${row} + 0.5) * h - term.debug.pane.scrollTop % h]`)
const hover = async (row, col) => { const [x, y] = await cell(row, col); await b.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(120) }
const click = async (row, col, more) => { const p = await cell(row, col); await mouse('mousePressed', ...p, more); await mouse('mouseReleased', ...p, more); await sleep(80) }
const drag = async (r0, c0, r1, c1, more) => { await mouse('mousePressed', ...await cell(r0, c0), more); await mouse('mouseMoved', ...await cell(r1, c1), more); await mouse('mouseReleased', ...await cell(r1, c1), more); await sleep(80) }
// How a dot of the picture on screen looks.
const colour = async (x, y) => {
  const r = await b.cmd('Page.captureScreenshot', { format: 'png', clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1, scale: 1 } })
  const png = Buffer.from(r.data, 'base64'), parts = []
  for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(png.subarray(i + 8, i + 8 + n)); i += n + 12 }
  // One dot: a byte for the filter, then its colour.
  return [...inflateSync(Buffer.concat(parts)).subarray(1, 4)]
}
const near = (a, c, by = 14) => c.every((v, i) => Math.abs(a[i] - v) <= by)
try {
  await until('window.ready')
  await run(`window.opened = []; window.copied = []; navigator.clipboard.writeText = async (t) => { copied.push(t) }`)
  await sleep(300)
  ok('a notification reaches the host', (await run(`return document.getElementById('note').textContent`)) === 'Demo: A program sent this.')
  ok('so does progress', (await run('return document.title')).startsWith('40%'))

  // Links
  const tip = () => run(`const t = document.querySelector('.bt-tip'); return t.hidden ? '' : t.textContent`)
  await hover(0, 3)
  ok('a marked link says where it leads', await tip() === 'https://example.com/marked', await tip())
  await hover(0, 40)
  ok('a written one ends where its sentence goes on', await tip() === 'https://example.com/a_(b)?c=d', await tip())
  await hover(0, 15)
  ok('text beside them is none', await tip() === '')
  await click(0, 40)
  await hover(6, 5); const file = await tip(); await click(6, 5)
  ok('a click opens it, and links the host found', JSON.stringify(await run('return opened')) === '["https://example.com/a_(b)?c=d","file src/main.js:12:3"]', [await run('return opened'), file])
  await run(`opened.length = 0`)
  await drag(0, 36, 0, 40)
  ok('dragging over a link selects and opens nothing', (await run('return opened.length')) === 0 && (await run('return term.selection()')).length === 5, await run('return term.selection()'))
  await run(`term.clearSelection(); term.write('\\x1b]8;;javascript:alert(1)\\x1b\\\\bad\\x1b]8;;\\x1b\\\\')`); await sleep(100)
  const last = await run('return term.debug.state().cursorPlace')
  await hover(last, 4)
  ok('an address that runs something is no link', await tip() === '', await tip())

  // Prompts
  ok('the output of a command can be selected', await run('return term.selectOutput(6) && term.selection().trim()') === 'src/main.js:12:3: error: this is only a demo', await run('return term.selection()'))
  await run('term.clearSelection()')

  // Copying
  await run(`term.write('\\x1b]52;c;' + btoa('from a program') + '\\x07')`); await sleep(100)
  ok('a program can copy', (await run('return copied.at(-1)')) === 'from a program')
  await run(`navigator.clipboard.writeText = async () => { throw 1 }; term.write('\\x1b]52;c;' + btoa('later') + '\\x07')`); await sleep(100)
  ok('if the browser refuses, a button asks', await run(`return !document.querySelector('.bt-ask').hidden`))
  await run(`navigator.clipboard.writeText = async (t) => { copied.push(t) }; document.querySelector('.bt-ask').click()`); await sleep(50)
  ok('and copies it', (await run('return copied.at(-1)')) === 'later')
  await show('wide')
  await drag(3, 1, 5, 4, { modifiers: 1 })
  ok('Alt and the mouse select a rectangle', (await run('return term.selection()')) === '1234\n漢字\n', await run('return term.selection()'))
  if (draw === 'gpu') { const [x, y] = await cell(3, 7); ok('and only it is marked', near(await colour(x, y + 8), [15, 17, 22]), await colour(x, y + 8)) }
  await mouse('mousePressed', ...await cell(4, 2), { button: 'right', buttons: 2 }); await sleep(80)
  ok("the browser's menu gets the selection", await run(`const t = document.querySelector('.bt-typing'); return t.classList.contains('menu') && t.value.startsWith('1234') && t.selectionEnd > 0 && document.elementFromPoint(${(await cell(4, 2)).join()}) === t`))
  await mouse('mouseReleased', ...await cell(4, 2), { button: 'right' })
  await key('Escape', 'Escape', 27); await hover(8, 8)
  ok('and goes away after', await run(`return !document.querySelector('.bt-typing').classList.contains('menu')`))

  // Finding
  await show('log')
  const t0 = await run(`const t = performance.now(); window.r = term.find('error'); return performance.now() - t`)
  const r = await run('return r')
  ok(`finds in 10,000 rows (${t0.toFixed(1)} ms)`, r.count > 100 && r.index === r.count - 1 && t0 < 60, { r, t0 })
  await sleep(100)
  const inView = () => run(`const n = document.querySelector('.bt-match.now'), p = term.debug.pane.getBoundingClientRect(); if (!n || n.hidden) return null; const q = n.getBoundingClientRect(); return q.top >= p.top && q.bottom <= p.bottom && q.width > 30`)
  ok('and shows the match', await inView() === true)
  for (let i = 0; i < 12; i++) await run('term.findNext(-1)')
  await sleep(100)
  ok('going up twelve times scrolls to it', await inView() === true && await run('return !term.following'))
  const at = await run(`return document.querySelector('.bt-match.now').getBoundingClientRect().top`)
  await run(`for (let i = 0; i < 20; i++) term.write('ERROR again\\r\\n')`); await sleep(500)
  ok('new output adds matches and moves nothing', Math.abs(at - await run(`return document.querySelector('.bt-match.now').getBoundingClientRect().top`)) < 1 && (await run(`return term.findNext(0)`)).count === r.count + 20, [r, await run('return term.findNext(0)')])
  ok('capitals and whole words count if asked', await run(`return term.find('ERR', { matchCase: true }).count > 0 && term.find('ERR', { wholeWord: true }).count === 0 && term.find('zzz').count === 0`))
  await run('term.clearFind()'); await sleep(80)
  ok('clearing takes the colours away', await run(`return !document.querySelector('.bt-match:not([hidden])')`))

  // Everything out again
  const out = await run(`const t = term.text(), v = term.output(5), h = term.html(5); return [t.length, t.split('\\n').length, t.slice(0, 60), v.length, v.slice(0, 60), h.length, h.slice(0, 90)]`)
  ok('text and output of everything', out[1] > 9000 && out[2].includes('#') && out[4].includes('\x1b[') && out[3] < 20000 && /<\w+/.test(out[6]), out)
  await run(`term.write('\\x1bc\\x1b[3J\\x1b[31mred\\x1b[0m plain'); window.again = term.output(); term.write('\\x1bc'); term.write(again)`); await sleep(100)
  ok('that output draws the same again', (await run('return term.debug.rowText(0)')) === 'red plain', await run('return [term.debug.rowText(0), again]'))

  // Colours
  await run(`term.write('\\x1bc\\x1b]11;#204060\\x07')`); await sleep(120)
  const [ex, ey] = await cell(10, 30)
  ok('a program changes the background', near(await colour(ex, ey), [32, 64, 96]), await colour(ex, ey))
  await run(`term.write('\\x1b]111\\x07\\x1b[?5h')`); await sleep(120)
  ok('and reverses the screen', near(await colour(ex, ey), [224, 228, 235]), await colour(ex, ey))
  await run(`term.write('\\x1bc')`)

  // Pictures
  await show('pictures'); await sleep(400)
  const pic = async (row, col, want, what) => { const [x, y] = await cell(row, col), c = await colour(x, y); ok(what, want(c), c) }
  await run('term.debug.pane.scrollTop = 0'); await sleep(200)
  await pic(1, 1, ([r, g, b]) => r > 230 && g > 80 && b > 60 && b < 130, 'a picture is drawn in its cells')
  await pic(1, 14, (c) => near(c, [15, 17, 22]), 'and not beside them')
  await pic(10, 22, ([r, g, b]) => near([r, b], [30, 140]), 'one below the text shows behind it')
  const two = new Set(); for (let i = 0; i < 6; i++) { const [x, y] = await cell(13, 9); two.add((await colour(x, y)).join()); await sleep(170) }
  ok('one that moves, moves', two.size === 2, [...two])
  await run('term.debug.pane.scrollTop = 1e6'); await sleep(200)
  ok('a piece of a picture stands for its placeholders', await run(`return [...document.querySelectorAll('.bt-pictures canvas')].filter((c) => parseFloat(c.style.width) > 60 && parseFloat(c.style.height) < 30).length >= 4`))
  ok('and its characters are not shown', await run(`return !document.querySelector('.bt-mirror').textContent.includes('\\u{10eeee}')`))
  await b.shot(new URL(`out/pictures-${draw}.png`, import.meta.url).pathname)
  const was = await run(`return document.querySelectorAll('.bt-pictures canvas').length`)
  await run(`term.write('\\x1b_Ga=d,d=I,i=5\\x1b\\\\')`); await sleep(150)
  ok('deleted pictures go', await run(`return document.querySelectorAll('.bt-pictures canvas').length`) < was)

  // Keys as keys, for programs that ask
  await show('line'); await run(`term.write('\\x1b[>11u'); term.focus(); term.debug.pane.scrollTop = 1e6`)
  await key('a', 'KeyA', 65); await sleep(100)
  const said = await run(`let s = ''; for (let i = 0; i < 40; i++) s += term.debug.rowText(i) + '\\n'; return s`)
  ok('a press and a release are told apart', said.includes('[97u') && said.includes('97;1:3u'), said.slice(-300))
  ok('nothing went wrong on the page', !b.logs.some((l) => /THROWN|error/i.test(l) && !/404/.test(l)), b.logs.slice(0, 4))
} catch (e) { ok(String(e).slice(0, 600), false, b.logs.slice(0, 4)) } finally { await b.close() }
console.log(bad ? `${bad} BAD` : `all right with ${draw}`)
process.exit(bad ? 1 : 0)
