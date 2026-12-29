// A computer: mouse and keyboard on links, selections, search, pictures, themes and marks.
import { ALT, CTRL, SHIFT, sleep } from './browser.mjs'
const near = (a, c, by = 14) => c.every((v, i) => Math.abs(a[i] - v) <= by)
export default async ({ open, ok, draw }) => {
  const p = await open(`/?theme=Blood%20Dark&draw=${draw}`, { width: 900, height: 640 }), { run, does, soon, find, click, hover, key, colour } = p
  const picked = () => run('return term.selection()'), by = (at, x, y = 0) => [at[0] + x, at[1] + y]
  const tip = async (at) => { await hover([800, 400]); await soon(`document.querySelector('.bt-tip').hidden`); await hover(at); await p.drawn(); return run(`const t = document.querySelector('.bt-tip'); return t.hidden ? '' : t.textContent`) }
  await run(`window.went = []; window.open = (u) => went.push(u); window.copied = []; navigator.clipboard.writeText = async (t) => { copied.push(t) }; term.focus()`)

  // Links
  await does('links; echo "see (https://example.com/a_(b)?c=d)."')
  ok('a marked link says where it leads', await tip(await find('where this lives', 3)) === 'https://github.com/luiscleto/bloodterm')
  ok('a written one ends where its sentence goes on', await tip(await find('https://example', 5)) === 'https://example.com/a_(b)?c=d')
  ok('text beside them is none', await tip(await find('see (https', 1)) === '')
  await click(await find('https://example', 5)); await click(await find('src/main.blood', 2))
  ok('a click opens it, and links of the page', await soon(`document.getElementById('note').textContent.includes('main.blood:12:3')`) && JSON.stringify(await run('return went')) === '["https://example.com/a_(b)?c=d"]', await run('return went'))
  await p.drag([await find('https://example', 0), await find('https://example', 4)])
  ok('dragging over a link selects and opens nothing', await picked() === 'https' && await run('return went.length') === 1, await picked())
  // A program broke this one itself, in a box. It is marked within the box.
  await run(`const n = term.size.cols - 4, a = 'https://a.test/' + 'x1/'.repeat(99), row = (t) => '\\u2502 ' + t.padEnd(n) + ' \\u2502\\r\\n'; term.write('\\x1b[2J\\x1b[H' + row(a.slice(0, n)) + row(a.slice(n, 2 * n)) + row(a.slice(2 * n, 2 * n + 9) + ' after') + '\\r\\n'); window.whole = a.slice(0, 2 * n + 9)`); await p.drawn()
  for (const y of [0, 1, 2]) ok(`an address broken in a box is one, from row ${y}`, await tip(await p.cell(y, 5)) === await run('return whole'))
  const marks = await run(`const all = [...document.querySelectorAll('.bt-link')].map((e) => e.getBoundingClientRect()); return all.map((r) => [r.left, r.right])`)
  ok('and marked without the borders', marks[0][0] === marks[1][0] && marks[1][0] === marks[2][0] && marks[0][1] === marks[1][1] && marks[2][1] < marks[1][1] && marks[0][0] > (await p.cell(0, 0))[0] && marks[0][1] < (await p.cell(0, await run('return term.size.cols - 1')))[0], marks)
  // Nothing says whether its last row belongs to it, so a click asks.
  await run('term.clearSelection()'); const had = await run('return went.length'); await click(await p.cell(1, 5))
  ok('a click on it asks which address it is', await soon(`document.querySelectorAll('.bt-reading').length === 2 && !document.querySelector('.bt-card').hidden`) && await run('return went.length') === had)
  await sleep(650); await p.button('Open', click); ok('and opens the one that is taken', await soon('went.at(-1) === whole'), await run('return went.at(-1)'))
  await does('')
  await run(`term.write('\\x1b]8;;javascript:alert(1)\\x1b\\\\bad\\x1b]8;;\\x1b\\\\')`)
  ok('an address that runs something is no link', await tip(await find('bad', 1)) === '')

  // Selecting and copying
  await key('c', CTRL); await does('cat poem.txt')
  await p.drag([await find('a steady', 2), await find('a prompt', 7)])
  ok('dragging selects, over rows', await picked() === 'steady pulse,\na prompt', await picked())
  ok('a mouse gets no handles', !await p.middle('.bt-handle.first'))
  await key('c', CTRL | SHIFT); ok('Ctrl+Shift+C copies', await soon(`copied.at(-1) === 'steady pulse,\\na prompt'`), await run('return copied'))
  const word = await find('breath', 2)
  if (!p.lacks.includes('clicks')) {
    await click(word); await click(word, { clickCount: 2 }); ok('a double click selects a word', await picked() === 'breath', await picked())
    await click(word, { clickCount: 3 }); ok('a triple click selects a line', await picked() === 'a prompt, a breath, a line.', await picked())
  }
  await does('emoji')
  const from = await find('12345'), to = [(await find('12345', 3))[0], (await find('Emoji:'))[1] - 16]
  await p.drag([from, to], { modifiers: ALT })
  ok('Alt and the mouse select a rectangle', (await picked()).trimEnd() === '1234\n漢字', await picked())
  if (!p.lacks.includes('menu')) {
    const at = await find('漢字漢字', 1)
    await p.mouse('mousePressed', at, { button: 'right', buttons: 2 })
    ok("the browser's menu gets the selection", await soon(`document.querySelector('.bt-typing.menu')?.value.startsWith('1234')`))
    await p.mouse('mouseReleased', at, { button: 'right' }); await key('Escape')
  }
  await does('copy from a program'); ok('a program can copy', await soon(`copied.at(-1) === 'from a program'`))
  await run(`navigator.clipboard.writeText = async () => { throw 1 }`); await does('copy later')
  ok('if the browser refuses, a button asks', await soon(`!document.querySelector('.bt-ask').hidden`))
  await run(`navigator.clipboard.writeText = async (t) => { copied.push(t) }`); await click(await p.middle('.bt-ask')); ok('and copies it', await soon(`copied.at(-1) === 'later'`))

  // Search
  await does('cat log.txt'); await run('term.focus()')
  await key('f', CTRL | SHIFT); await p.type('error')
  const told = () => run(`return document.querySelector('.bt-find output').value`)
  await soon(`document.querySelector('.bt-find output').value.includes('/')`)
  const [n, all] = (await told()).split('/').map(Number)
  ok('Ctrl+Shift+F finds the newest', n === all && all > 5, [n, all])
  for (let i = 0; i < 4; i++) await key('Enter')
  await p.drawn()
  ok('Enter goes up and shows the match', await told() === `${n - 4}/${all}` && await run(`const m = document.querySelector('.bt-match.now').getBoundingClientRect(), r = term.debug.pane.getBoundingClientRect(); return m.width > 30 && m.top >= r.top && m.bottom <= r.bottom`), await told())
  const place = await run(`return document.querySelector('.bt-match.now').getBoundingClientRect().top`)
  await run(`term.write('ERROR again\\r\\n'.repeat(20))`); await p.drawn()
  ok('new output adds matches and moves nothing', await soon(`document.querySelector('.bt-find output').value.endsWith('/${all + 20}')`) && Math.abs(place - await run(`return document.querySelector('.bt-match.now').getBoundingClientRect().top`)) < 1, await told())
  ok('matches are marked beside the scroll bar', await run(`const r = document.querySelector('.bt-ruler'), d = r.getContext('2d').getImageData(0, 0, r.width, r.height).data; return !r.hidden && d.some((x) => x)`))
  await key('Escape')
  ok('Escape closes it, clears the marks and gives the keyboard back', await soon(`document.querySelector('.bt-find').hidden && document.querySelector('.bt-ruler').hidden && !document.querySelector('.bt-match:not([hidden])') && document.activeElement.matches('.bt-typing')`))
  const before = await run('return term.debug.pane.scrollTop')
  await p.cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 300, deltaX: 0, deltaY: -400 })
  ok('the wheel scrolls', await soon(`${before} - term.debug.pane.scrollTop > 200`))

  await key('f', CTRL | SHIFT); await run(`await Promise.all(document.querySelector('.bt-find').getAnimations().map((a) => a.finished))`); await click(await run(`const r = document.querySelector('.bt-find [aria-label="Regular expression"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`))
  await run(`document.querySelector('.bt-find input').select()`); await p.type('took \\d+\\.\\d ms$')
  ok('a pattern finds what it describes', await soon(`/^\\d+\\/\\d+$/.test(document.querySelector('.bt-find output').value)`) && await soon(`document.querySelector('.bt-match.now')?.getBoundingClientRect().width > 60`), [await told(), await run(`const e = document.querySelector('.bt-match.now'); return [document.querySelector('.bt-find input').value, [...document.querySelectorAll('.bt-find [aria-pressed]')].map((b) => b.ariaPressed).join(), e?.style.cssText, e && term.debug.rowText(Math.round((e.getBoundingClientRect().y - term.debug.pane.getBoundingClientRect().y) / e.getBoundingClientRect().height))]`)])
  await p.type('('); ok('an unfinished one says so', await soon(`document.querySelector('.bt-find output').value === 'incomplete'`), await told())
  // Blood keeps at most 1023 things for a page at a time, and every letter typed is another search.
  ok('patterns can be searched for all day', !await run(`for (let i = 0; i < 1100; i++) { const r = term.find('took ' + i + '\\\\d', { pattern: true }); if (r.wrong) return i + ' ' + r.why } return ''`), await run(`return JSON.stringify(term.find('took \\\\d', { pattern: true }))`))
  await key('Escape')

  // Fingers on a trackpad
  ok('every column is in view beside the scroll bar', await run('return term.size.cols === term.fits.cols && term.debug.pane.scrollWidth <= term.debug.pane.clientWidth'), await run('return [term.size.cols, term.fits.cols, term.debug.pane.scrollWidth, term.debug.pane.clientWidth]'))
  const wide = await run('return term.size.cols'), spread = (deltaY) => p.cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 300, deltaX: 0, deltaY, modifiers: CTRL })
  if (!p.lacks.includes('pinch')) {
    await spread(-30); ok('a pinch on a trackpad makes the text larger', await soon(`term.size.cols < ${wide}`)); await sleep(400)
    await spread(30); ok('and smaller', await soon(`term.size.cols === ${wide}`), await run(`return [${wide}, term.size.cols, getComputedStyle(term.element).fontSize]`)); await sleep(400)
  }

  // Scripts whose letters join
  await does('emoji'); const greeting = await find('مرحبا'), clip = { x: greeting[0] - 40, y: greeting[1] - 10, width: 160, height: 20 }, seen = async () => (await p.drawn(), (await p.cmd('Page.captureScreenshot', { format: 'png', clip: { scale: 1, ...clip } })).data)
  const whole = await seen(); await run('term.setOptions({ joinLetters: false })'); const single = await seen(); await run('term.setOptions({ joinLetters: true })')
  ok('letters of a word join, unless turned off', whole !== single && whole === await seen())
  if (draw === 'rows') ok('a word is one piece', await run(`return [...document.querySelectorAll('.bt-row span')].some((e) => e.textContent === 'مرحبا')`))

  // WebKit refuses files that Chromium takes
  const refused = await run(`await Promise.allSettled([...document.fonts].map((f) => f.load())); return [...document.fonts].filter((f) => f.status !== 'loaded').map((f) => f.family + ' ' + f.weight + ' ' + f.style)`)
  ok('every font loads', !refused.length, refused)

  // Slanted letters stick out of their cells
  await does('clear'); await run(`term.setOptions({ fontSize: 40 }); await document.fonts.load('italic 40px "Open Mono"')`)
  const out = await run(`const g = new OffscreenCanvas(1, 1).getContext('2d'); g.font = 'italic 40px "Open Mono"'; return [...'0dfjkblJT/'].map((c) => { const m = g.measureText(c); return [c, m.actualBoundingBoxRight - m.width, m.width] }).sort((a, b) => b[1] - a[1])[0]`)
  await run(`term.write('\\r\\n\\x1b[3m${out[0]}\\x1b[23m \\r\\n')`); await p.drawn(); const edge = await find(out[0], 0)
  const beyond = await run(`const i = await createImageBitmap(new Blob([Uint8Array.from(atob('${(await p.cmd('Page.captureScreenshot', { format: 'png', clip: { x: Math.ceil(edge[0] + out[2] / 2), y: edge[1] - 25, width: 3, height: 50, scale: 1 } })).data}'), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(3, 50), g = c.getContext('2d'); g.drawImage(i, 0, 0); return Math.max(...g.getImageData(0, 0, 3, 50).data.filter((_, k) => k % 4 === 1))`)
  ok('slanted letters are not cut off', out[1] > .9 && beyond > 90, [out, edge, beyond])
  await run('term.setOptions({ fontSize: 14 })')

  // Pictures
  await does('pictures'); await run('term.scrollPages(-9)')
  const hue = async (what, at, right) => { let c; for (let i = 0; i < 20; i++) { c = await colour(at); if (right(c)) break } ok(what, right(c), c) }
  const h = await run(`return parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h'))`), first = await find('Kitty protocol')
  await hue('a picture is drawn in its cells', by(first, 8, h), ([r, g, b]) => r > 230 && g > 80 && b > 60 && b < 130)
  await hue('and not beside them', by(first, 120, h), (c) => near(c, [15, 17, 22]))
  await hue('one below the text shows behind it', by(await find('text on a picture'), 185), ([r, , b]) => near([r, b], [30, 140]))
  const moving = by(await find('Moving:'), 72, h / 3), two = new Set()
  for (let i = 0; i < 60 && two.size < 2; i++) two.add((await colour(moving)).join())
  ok('one that moves, moves', two.size === 2, [...two])
  await run('term.toLatest()'); await p.drawn()
  const canvases = () => run(`return document.querySelectorAll('.bt-pictures canvas').length`), many = await canvases()
  ok('placeholders become pictures, and are no text', many >= 4 && !(await p.text()).includes('\u{10eeee}'), many)
  await run(`term.write('\\x1b_Ga=d,d=I,i=5\\x1b\\\\')`); await p.drawn(); ok('deleted pictures go', await canvases() < many)

  // Marks, bell and progress
  await does('true'); await run(`term.type('false'); term.key('Enter')`)
  ok('a failed command is marked, and one that went well quietly', await soon(`document.querySelectorAll('.bt-mark.failed:not([hidden])').length === 1 && document.querySelectorAll('.bt-mark:not([hidden])').length === 2`))
  await does('clear'); ok('clear takes old marks away', await soon(`document.querySelectorAll('.bt-mark:not([hidden])').length <= 1`))
  await p.type('build'); await key('Enter')
  ok('a build shows its progress', await soon(`!document.querySelector('.bt-progress').hidden && document.title.includes('%')`))
  ok('rings when it fails, and progress goes', await soon(`document.querySelector('.bt-bell').classList.contains('rung') && document.querySelector('.bt-progress').hidden`, 6000))
  const trail = (to) => run(`let seen = false; const el = document.querySelector('.bt-trail'), t0 = performance.now(); term.write(${JSON.stringify(to)}); while (performance.now() - t0 < 450) { seen ||= !el.hidden; await new Promise(requestAnimationFrame) } return [seen, el.hidden]`)
  ok('a jump leaves a trail that ends soon', (await trail('\x1b[3;60H')).join() === 'true,true')
  ok('typing leaves none', !(await trail('x'))[0])
  if (!p.lacks.includes('media')) { await p.media({ 'prefers-reduced-motion': 'reduce' }); ok('nor does anything for who wants calm', !(await trail('\x1b[20;5H'))[0]) }

  // Colours
  await run(`term.write('\\x1bc\\x1b]11;#204060\\x07')`); const spot = await p.cell(10, 30)
  await hue('a program changes the background', spot, (c) => near(c, [32, 64, 96]))
  await run(`term.write('\\x1b]111\\x07\\x1b[?5h')`); await hue('and reverses the screen', spot, (c) => near(c, [224, 228, 235])); await run(`term.write('\\x1bc')`)
  const choose = (v) => run(`const e = document.getElementById('theme'); e.value = '${v}'; e.onchange()`)
  if (!p.lacks.includes('media')) {
    await choose('auto'); await p.media({ 'prefers-color-scheme': 'light' })
    ok('it can follow the system to light', await soon(`term.theme.name === 'Blood Light'`)); await hue('and shows it', spot, (c) => near(c, [250, 251, 253]))
    await p.media({ 'prefers-color-scheme': 'dark' }); ok('and back to dark', await soon(`term.theme.name === 'Blood'`))
  }
  await run(`const d = new DataTransfer(); d.items.add(new File(['background = 101010\\nforeground=#eeeeee\\npalette = 1=#ff0000\\n'], 'mine')); dispatchEvent(new DragEvent('drop', { dataTransfer: d, cancelable: true }))`)
  ok("Ghostty's theme files can be dropped on it", await soon(`getComputedStyle(term.element).getPropertyValue('--bt-base') === '#101010'`)); await hue('and colour it', spot, (c) => near(c, [16, 16, 16], 3))

  // In a narrow window the tip of a long address keeps clear of the way to the newest.
  await run(`document.querySelector('main').style.width = '420px'; term.write('\\x1b[H\\x1b[2J\\x1b[3J' + 'https://a.test/' + 'long-'.repeat(20) + '\\r\\n' + 'some words\\r\\n'.repeat(90))`); await p.drawn(); await p.drawn()
  await run('term.debug.pane.scrollTop = 0'); await soon(`!document.querySelector('.bt-latest').hidden`); await p.drawn()
  await hover(await p.find('https://a.test', 3)); await soon(`!document.querySelector('.bt-tip').hidden`)
  const [tipBox, latestBox] = await run(`return ['.bt-tip', '.bt-latest'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] })`)
  ok('a tip and the way to the newest lie side by side', tipBox[2] - tipBox[0] > 150 && tipBox[2] <= latestBox[0], [tipBox, latestBox])
}
