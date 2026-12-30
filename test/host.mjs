// What a host relies on: options, events, limits on what programs may do, several terminals, closing.
import { CTRL, SHIFT, sleep } from './browser.mjs'
export default async ({ open, ok, draw }) => {
  const module = await import('../web/terminal.js').catch((e) => e)
  ok('it can be imported where there is no page', typeof module.openTerminal === 'function', module.message)
  const b = await open('/test/page.html', { width: 800, height: 600 }), { run, key, click } = b
  b.expects = /404|wasm|no search with patterns/
  const is = async (what, code, want) => { const got = await run(code); ok(what, JSON.stringify(got) === JSON.stringify(want), got) }
  const throws = (code) => run(`try { ${code}; return '' } catch (e) { return e.constructor.name }`)
  // A mouse over it while the font still loads.
  const opening = run(`window.t = await open_('a', { painter: '${draw}', cursorStyle: 'bar', words: { copy: 'Kopieren' } }); return true`)
  for (let i = 0; i < 6; i++) { await b.hover([50 + i, 50]); await sleep(15) }
  await opening; await run('await t.debug.drawNow()')
  ok('moving the mouse while it opens does no harm', !b.logs.some((l) => /THROWN/.test(l)), b.logs)
  await is('it uses the painter asked for', 'return t.painter', draw)
  await is('and the cursor asked for', 'return t.debug.state().cursorShape', 2)
  await is('words can be changed one by one', `return [...document.querySelectorAll('.bt-bar button')].map((b) => b.textContent).slice(0, 2)`, ['Kopieren', 'Select all'])

  ok('an unknown option is refused', await throws(`await open_('b', { colour: 1 })`) === 'TypeError' && await throws(`t.setOptions({ padding: 3 })`) === 'TypeError')
  ok('so is one that is fixed, and an unknown painter', await throws(`t.setOptions({ history: 3 })`) === 'TypeError' && await throws(`await t.usePainter('webgl')`) === 'TypeError')
  await is('a refused terminal leaves nothing in the page', `return document.querySelectorAll('#b *').length`, 0)
  await is('nor does one whose painter is refused', `try { await open_('b', { painter: 'x' }) } catch {} return document.querySelectorAll('#b *').length`, 0)
  await is('a missing module is reported and leaves nothing', `let e; try { await open_('b', { wasm: '/web/none.wasm' }) } catch (x) { e = 1 } return [e, document.querySelectorAll('#b *').length]`, [1, 0])

  const cols = await run('return t.size.cols')
  await run('t.setOptions({ fontSize: 20 })'); await run('await t.debug.drawNow()')
  ok('a larger font leaves fewer columns, and tells', await run('return t.size.cols') < cols && await run(`return t.heard('Size').at(-1).cols === t.size.cols`))
  await run('t.setOptions({ fontSize: 14, paddingX: 40 })'); await run('await t.debug.drawNow()')
  ok('so does more padding', await run('return t.size.cols') < cols)
  const draws = await run('t.setOptions({ paddingX: 12 }); await new Promise((r) => setTimeout(r, 300)); return t.debug.stats.draws')
  await is('a change that needs no new size draws once', `t.setOptions({ bell: false }); await new Promise((r) => setTimeout(r, 200)); return t.debug.stats.draws - ${draws}`, 1)
  await is('columns can be set by hand', `t.setOptions({ autofit: false }); t.resize(33, 7); return t.size`, { cols: 33, rows: 7 })
  // Too wide, it scrolls sideways, and the bar for that takes some of the height.
  const drawnTo = (cols) => run(`const pane = document.querySelector('#a .bt-pane'); t.resize(${cols}, 7); await t.debug.drawNow(); await new Promise((r) => setTimeout(r, 100)); await t.debug.drawNow(); return { bar: pane.offsetHeight - pane.clientHeight, short: ${draw === 'gpu'} ? Math.round(pane.clientHeight - document.querySelector('#a canvas').getBoundingClientRect().height) : 0 }`)
  const wide = await drawnTo(300), narrow = await drawnTo(33)
  ok('a bar to scroll sideways leaves no gap behind', !wide.short && !narrow.short, { wide, narrow })
  await run(`t.setOptions({ autofit: true }); window.fit = t.fits.rows; t.resize(300, 7); await new Promise((r) => setTimeout(r, 200))`)
  await is('nor does it take back the size that the host set', 'return [t.size, t.fits.rows === fit]', [{ cols: 300, rows: 7 }, true])
  await run(`t.setOptions({ autofit: false }); t.resize(33, 7)`)
  await run(`t.write('text'); t.resize(300, 7); await t.debug.drawNow(); t.selectAll()`)
  const bar = await run(`const p = t.debug.pane, r = p.getBoundingClientRect(); return p.offsetHeight > p.clientHeight ? [r.x + 60, r.bottom - 4] : null`)
  if (bar) { await click(bar); await is('the scroll bar below is not the text', `return t.selection().includes('text')`, true) }
  await run(`t.clearSelection(); window.fits = []; t.setOptions({ onFit: (f) => fits.push(f) }); t.element.style.display = 'none'; await new Promise((r) => setTimeout(r, 200))`)
  await is('hiding it tells no size', 'return fits', [])
  await run(`t.element.style.display = ''; t.setOptions({ autofit: true, onFit: null }); t.write('\\x1bc')`)

  // Typing
  await run('t.focus()'); await key('a'); await run(`t.type('é'); t.paste('x\\ny'); t.key('ArrowUp')`)
  await is('typed, pasted and pressed', `return t.heard('Data')`, ['a', 'é', 'x\ry', '\x1b[A'])
  await is('a held Ctrl counts once', `t.holdModifiers(4); t.type('c'); t.type('c'); return [t.heard('Data').slice(-2), t.heard('Modifiers'), t.modifiers]`, [['\x03', 'c'], [4, 0], 0])
  await run(`t.write('\\x1b[>8u'); t.holdModifiers(4)`); await key('a')
  await is('also for a program that wants every key as a key', `const s = t.heard('Data').pop(); t.write('\\x1b[<u'); return [s, t.modifiers]`, ['\x1b[97;5u', 0])
  await run('t.setOptions({ readOnly: true })'); await key('b'); await run(`t.type('no'); t.paste('no'); t.key('Enter')`)
  await is('read only sends nothing', `return t.heard('Data').length`, 7)
  await run(`t.setOptions({ readOnly: false, onKey: (e) => e.key !== 'Escape' })`); await key('Escape')
  await is('the host can keep a key', `return t.heard('Data').length`, 7)
  await run(`t.setOptions({ onKey: () => false })`); for (const k of ['q', 'Enter', 'Backspace']) await key(k)
  await is('also one that types text', `t.setOptions({ onKey: undefined }); return t.heard('Data').length`, 7)

  // Programs
  await run(`window.copied = []; navigator.clipboard.writeText = async (x) => { copied.push(x) }`)
  await run(`t.write('\\x1b]52;c;aGk=\\x07\\x1b]52;c;!!\\x07\\x1b]52;c;?\\x07')`); await run('await t.debug.drawNow()')
  await is('a program may copy, but not read', `return [copied, t.heard('Copy'), t.heard('Data').length]`, [['hi'], ['hi'], 7])
  await run(`t.setOptions({ programCopies: false, readClipboard: async () => 'geheim é' }); t.write('\\x1b]52;c;aGk=\\x07\\x1b]52;c;?\\x07')`); await run('await t.debug.drawNow()')
  await is('unless the host decides otherwise', `const s = t.heard('Data').at(-1); return [copied.length, s.slice(0, 7), new TextDecoder().decode(Uint8Array.from(atob(s.slice(7, -2)), (c) => c.charCodeAt(0)))]`, [1, '\x1b]52;c;', 'geheim é'])
  await is('so was all that was typed; the answer was the terminal’s', `return t.heard('From').join(' ')`, 'user '.repeat(7) + 'terminal')
  await run(`t.write('\\x1b[?1004h\\x1b[?1000h\\x1b[c'); t.debug.pane.scrollTop = 0; document.activeElement.blur()`); await click([200, 200])
  await is('as are answers and the focus, but not the mouse', `const n = t.heard('Data').length - 8, d = t.heard('Data').slice(-n), f = t.heard('From').slice(-n); t.write('\\x1b[?1004l\\x1b[?1000l'); return [...new Set(d.map((x, i) => f[i] + ' ' + x.slice(1, 3)))].sort()`, b.lacks.includes('focus') ? ['terminal [?', 'user [M'] : ['terminal [?', 'terminal [I', 'terminal [O', 'user [M'])

  await run(`t.setOptions({ onKey: (e) => { if (e.type === 'keydown') document.activeElement.blur(); return false } }); t.focus()`); await key('Escape'); await run('t.setOptions({ onKey: undefined }); t.focus()'); await b.type('z')
  await is('text that comes after a kept key moved the focus', `return t.heard('Data').at(-1)`, 'z')

  // Pictures
  const asks = '\\x1b_Ga=q,i=7,f=24,s=1,v=1;AAAA\\x1b\\\\\\x1b[c', dot = '\\x1b_Ga=T,i=8,f=24,s=1,v=1,c=2,r=1,q=2;AAAA\\x1b\\\\', sixel = '\\x1bPq#0~~\\x1b\\\\'
  const canvases = `await t.debug.drawNow(); await t.debug.drawNow(); return document.querySelectorAll('#a canvas:not(.bt-text)').length`
  const none = await run(canvases); await run(`t.write('${dot}${sixel}')`)
  await is('programs show pictures', canvases, none + 2)
  await is('and are told that they can', `t.write('${asks}'); return t.heard('Data').at(-1).startsWith('\\x1b_Gi=7;OK')`, true)
  await is('also of Sixel, and of the clipboard where it is theirs', `const says = () => { t.write('\\x1b[c'); return t.heard('Data').at(-1) }, a = says(); t.setOptions({ programCopies: true }); const b = says(); t.setOptions({ programCopies: false }); return [a, b]`, ['\x1b[?62;4;22c', '\x1b[?62;4;22;52c'])
  await is('one that claims to be huge never reaches the browser', `const real = createImageBitmap; let asked = 0; window.createImageBitmap = (...a) => { asked++; return real(...a) }
    const png = (side) => { const b = new Uint8Array(33); b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]); new DataView(b.buffer).setUint32(16, side); new DataView(b.buffer).setUint32(20, side); b[24] = 8; b[25] = 6; return btoa(String.fromCharCode(...b)) }
    const show = async (side) => { asked = 0; t.write('\\x1b_Ga=T,i=9,f=100;' + png(side) + '\\x1b\\\\'); await t.debug.drawNow(); await t.debug.drawNow(); return [asked, t.heard('Data').at(-1).slice(1, 11)] }
    const said = [await show(5000), await show(16)]; window.createImageBitmap = real; return said`, [[0, '_Gi=9;ENOS'], [1, '_Gi=9;OK\x1b\\']])
  // Files, as iTerm2 takes them: the left half is red, the right one blue. Each is told by its size on the page and two of its dots.
  await run(`t.write('\\x1bc'); window.base64 = (b) => { let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s) }
    window.file = async (type) => { const c = new OffscreenCanvas(60, 40), g = c.getContext('2d'); g.fillStyle = '#f00'; g.fillRect(0, 0, 30, 40); g.fillStyle = '#00f'; g.fillRect(30, 0, 30, 40); return new Uint8Array(await (await c.convertToBlob({ type: 'image/' + type, quality: 1 })).arrayBuffer()) }
    window.drawn = async (b, how = '') => {
      t.write('\\x1b[2J\\x1b[H\\x1b]1337;File=inline=1' + how + ':' + (typeof b === 'string' ? b : base64(b)) + '\\x07'); await t.debug.drawNow()
      const near = (c, x, y) => { const d = c.getContext('2d').getImageData(x * (c.width - 1), y * (c.height - 1), 1, 1).data; return d[3] < 200 ? '-' : d[0] > 200 && d[2] < 60 ? 'red' : d[2] > 200 && d[0] < 60 ? 'blue' : [...d].join() }
      for (let i = 0; i < 100; i++) { const c = document.querySelector('#a .bt-pictures canvas'); if (c && near(c, 0, 0) !== '-') { const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), near(c, 0, 0), near(c, 1, 0), near(c, 0, 1)].join(' ') } await new Promise((r) => setTimeout(r, 20)) }
      return 'nothing'
    }`)
  // Safari makes no WebP.
  for (const type of ['png', 'jpeg', 'webp']) await is(`a file is shown: ${type}`, `return drawn(await file('${type}'))`, '60 40 red blue red')
  await is('a GIF too', `return drawn('R0lGODlhHgAUAPAAAP8AAAAAACH5BAAAAAAALAAAAAAeABQAAAIXhI+py+0Po5y02ouz3rz7D4biSJZmUgAAOw==')`, '30 20 red red red')
  await is('a photo that lies on its side stands up', `const b = await file('jpeg'), exif = [255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]; return drawn(new Uint8Array([...b.slice(0, 2), ...exif, ...b.slice(2)]))`, '40 60 red red blue')
  await is('stretched if asked', `const h = parseFloat(getComputedStyle(t.element).getPropertyValue('--bt-h')) * 5, s = await drawn(await file('png'), ';width=5;height=5;preserveAspectRatio=0'), n = s.split(' '); return [n[1] === String(Math.round(h)), Number(n[0]) < h, ...n.slice(2)]`, [true, true, 'red', 'blue', 'red'])
  await is('few are decoded at once, and all in the end', `const real = createImageBitmap, b = base64(await file('png')); let now = 0, most = 0
    window.createImageBitmap = async (...a) => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 30)); now--; return real(...a) }
    t.write('\\x1b[2J\\x1b[H' + ('\\x1b]1337;File=inline=1;width=2;doNotMoveCursor=1:' + b + '\\x07\\x1b[3C').repeat(12)); await t.debug.drawNow()
    const full = () => [...document.querySelectorAll('#a .bt-pictures canvas')].filter((c) => c.getContext('2d').getImageData(0, 0, 1, 1).data[0] > 200).length
    for (let i = 0; i < 100 && full() < 12; i++) await new Promise((r) => setTimeout(r, 20))
    window.createImageBitmap = real; return [full(), most]`, [12, 4])
  await run(`t.write('\\x1bc${dot}${sixel}')`)
  await run('t.setOptions({ pictures: false })'); await is('turned off, those there go', canvases, none)
  await run(`t.write('${dot}${sixel}')`); await is('and none come', canvases, none)
  await is('nor does an answer', `t.write('${asks}'); return t.heard('Data').at(-1)`, '\x1b[?62;22c')
  await run(`t.setOptions({ pictures: true }); t.write('${dot}')`); await is('until they are allowed again', canvases, none + 1)
  await run(`t.write('\\x1bc')`)

  await run(`t.write('\\x1b]7;file://h/tmp\\x07\\x1b]2;name\\x07\\x07\\x1b]133;A\\x07$ \\x1b]133;C\\x07out\\r\\n\\x1b]133;D;3\\x07')`)
  await is('folder, title, bell and marks are told', `return [t.heard('Folder').length, t.heard('Title').at(-1), t.heard('Bell').length, t.heard('Mark').map((m) => m.kind + (m.code ?? ''))]`, [1, 'name', 1, ['prompt', 'output', 'end3']])

  // Links
  await run(`window.went = []; t.setOptions({ linkClick: 'ctrl', onLink: (u) => went.push(u) }); t.write('\\x1bchttps://a.example/x')`); await run('await t.debug.drawNow()')
  const c = await run(`const r = document.querySelector('.bt-pane').getBoundingClientRect(); return [r.x + 40, r.y + 8]`)
  await click(c)
  await is('a plain click opens nothing if Ctrl is asked for', 'return went', [])
  await click(c, { modifiers: CTRL })
  await is('and Ctrl with a click does', 'return went', ['https://a.example/x'])

  // Everything out again, and search as a function
  await run(`t.write('\\x1bc\\x1b[>11u'); t.focus()`); await key('a')
  await is('a press and a release are told apart', `const d = t.heard('Data').slice(-2); t.write('\\x1b[<u'); return d`, ['\x1b[97u', '\x1b[97;1:3u'])
  await is('its output draws the same again', `t.write('\\x1bc\\x1b[3J\\x1b[31mred\\x1b[0m plain'); const again = t.output(); t.write('\\x1bc'); t.write(again); return [t.debug.rowText(0), again.includes('\\x1b['), t.text().trim(), /<\\w+/.test(t.html())]`, ['red plain', true, 'red plain', true])
  await is('capitals and whole words count if asked', `t.write('\\r\\nError ERR'); return [t.find('err').count, t.find('ERR', { matchCase: true }).count, t.find('ERR', { wholeWord: true }).count, t.find('zzz').count]`, [2, 1, 1, 0])
  // The module for patterns comes with the first of them, or later if it can't be had.
  await run(`window.asked = () => performance.getEntriesByType('resource').filter((r) => /pattern\\.wasm/.test(r.name)).length
    window.ends = async (t, s, o) => { const n = t.heard('Find').length, now = t.find(s, { pattern: true, ...o }); for (let i = 0; i < 1000 && (t.heard('Find').length === n || t.heard('Find').at(-1).searching); i++) await new Promise((r) => setTimeout(r, 5)); return [now, t.heard('Find').at(-1)] }`)
  await is('only a pattern loads the module for patterns, and one that is missing is told', `const none = asked(), was = window.fetch; window.fetch = (url, ...more) => was(/pattern/.test(url) ? '/web/none.wasm' : url, ...more); t.write('\\r\\nerror 12'); const r = await ends(t, 'err.r'); window.fetch = was; return [none, ...r, t.find('error 12').count]`,
    [0, { count: 0, index: -1, searching: true }, { count: 0, index: -1, wrong: true, why: 'failed' }, 1])
  await is('the next one tries again', `return await ends(t, 'err.r 12')`, [{ count: 0, index: -1, searching: true }, { count: 1, index: 0 }])
  await is('a pattern finds over wrapped lines, and by word', `t.write('\\x1bc\\x1b[3J' + 'x'.repeat(t.size.cols - 3) + ' ab1234 AB56 日本9 é\\r\\n'); while (t.waiting) await new Promise((r) => setTimeout(r, 5)); const f = (s, o) => t.find(s, { pattern: true, ...o }).count; return [f('ab\\\\d+'), f('ab\\\\d+', { matchCase: true }), f('\\\\d', { wholeWord: true }), f('日.9 é$'), f('É'), f('q*')]`, [2, 1, 0, 1, 1, 0])
  await is('its boxes are where the text is', `t.find('本9', { pattern: true }); await t.debug.drawNow(); const e = document.querySelector('#a .bt-match.now'), h = e.getBoundingClientRect(); return [Math.round(h.width / t.cell.width), t.debug.rowText(Math.floor((h.top - t.debug.pane.getBoundingClientRect().top) / t.cell.height + 0.01)).includes('本9')]`, [3, true])
  await is('one that is not finished or not supported says so', `return ['(', '(?<=a)b', '(a)\\\\1'].map((s) => t.find(s, { pattern: true }).why)`, ['incomplete', 'unsupported', 'unsupported'])
  await is('plain text is no pattern, and whole words may begin with a sign', `t.write('\\r\\nf(x) f(xy) a.c abc'); const f = (s, o) => t.find(s, o).count; return [f('(x'), f('a.c'), f('(x)', { wholeWord: true }), f('(x', { wholeWord: true }), f('[')]`, [2, 1, 1, 1, 0])
  await run('t.clearFind()')
  // A long history is searched in pieces. The nearest matches come first, and the last word is right.
  await run(`window.l = await open_('b', { painter: '${draw}', history: 60000, autofit: false, cols: 200, rows: 10 }); l.write(Array.from({ length: 60000 }, (_, i) => 'line ' + i + ' ' + 'x'.repeat(150)).join('\\r\\n')); while (l.waiting) await new Promise((r) => setTimeout(r, 5)); await l.debug.drawNow()
    window.last = () => l.heard('Find').at(-1); window.ended = async () => { for (let i = 0; i < 1000 && (l.findNext(0).searching || last()?.searching); i++) await new Promise((r) => setTimeout(r, 5)); return last() }`)
  const first = await run(`const f = l.find('LINE \\\\d+', { pattern: true }); return f`)
  ok('a long search says that it goes on, and has the newest at once', first.searching && first.count > 100 && first.count < 60000 && first.index === first.count - 1, first)
  await is('and tells when it has all', `return await ended()`, { count: 60000, index: 59999 })
  await is('another search ends it', `l.find('line'); l.find('line 7 '); const f = await ended(); await new Promise((r) => setTimeout(r, 100)); return [f, last()]`, [{ count: 1, index: 0 }, { count: 1, index: 0 }])
  await is('so does clearing it', `l.find('line'); l.clearFind(); await new Promise((r) => setTimeout(r, 150)); return last()`, { count: 0, index: -1 })
  await is('a step stays on its match while others come', `l.toLatest(); await l.debug.drawNow(); l.find('line \\\\d+', { pattern: true }); l.findNext(-1); await ended(); return last().index`, 59998)
  // Places must be right whatever happens while it goes on.
  const marked = `await l.debug.drawNow(); const e = document.querySelector('#b .bt-match.now'), h = parseFloat(getComputedStyle(l.element).getPropertyValue('--bt-h')); return e && l.debug.rowText(Math.floor((e.getBoundingClientRect().top - l.debug.pane.getBoundingClientRect().top) / h + 0.01)).slice(0, 11)`
  for (const [what, act] of [['output', `l.write('more\\r\\n'.repeat(3000))`], ['a new size', 'l.resize(90, 12)'], ['restore', 'l.restore(l.save())']]) {
    await run(`l.toLatest(); l.find('line 59000 '); ${act}; while (l.waiting) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 400)); await ended()`)
    const shown = await run(marked), count = await run('return last().count')
    ok(`${what} meanwhile gives no wrong places`, count === 1 && shown === 'line 59000 ', [count, shown])
  }
  await is('what output brings meanwhile is found too', `l.write('\\r\\n'); l.find('later on'); const goes = last().searching ?? l.findNext(0).searching; l.write('later on\\r\\n'.repeat(5)); for (let i = 0; i < 1000 && last().count < 5; i++) await new Promise((r) => setTimeout(r, 5)); return [goes, last().count]`, [true, 5])
  await is('a new size in the middle of a pattern loses no match', `document.body.append(Object.assign(document.createElement('div'), { id: 'c' })); const s = await open_('c', { autofit: false, cols: 80, rows: 10 }); s.write(('x'.repeat(8000) + '\\r\\n').repeat(8)); while (s.waiting) await new Promise((r) => setTimeout(r, 5))
    const all = async () => { for (let i = 0; i < 2000; i++) { await new Promise((r) => setTimeout(r, 10)); const f = s.findNext(0); if (!f.searching && f.count) return f.count } }, got = []
    for (const rows of [10, 11, 10]) { s.find('x.*y|x', { pattern: true }); await new Promise((r) => setTimeout(r, 30)); s.resize(80, rows + 1); await new Promise((r) => setTimeout(r, 20)); got.push(await all()) } s.close(); document.getElementById('c').remove(); return got`, [64000, 64000, 64000])
  await is('the next match can be asked for at any moment', `l.find('line 5900'); l.resize(91, 12); l.findNext(); l.findNext(-1); l.write('\\x1bc'); while (l.waiting) await new Promise((r) => setTimeout(r, 5)); l.findNext(); await new Promise((r) => setTimeout(r, 400)); l.write('line 1\\r\\nline 2'); l.find('line'); l.clear(); l.findNext(); await new Promise((r) => setTimeout(r, 100)); return [l.findNext().count, l.size.cols]`, [1, 91])
  await run(`l.write(Array.from({ length: 60000 }, (_, i) => 'line ' + i + ' ').join('\\r\\n')); while (l.waiting) await new Promise((r) => setTimeout(r, 5))`)
  await is('nothing is found in what was cleared meanwhile', `l.toLatest(); l.find('line 5900'); const goes = l.findNext(0).searching; l.clear(); for (let i = 0; i < 1000 && (last().count || last().searching); i++) await new Promise((r) => setTimeout(r, 5)); return [goes, last()]`, [true, { count: 0, index: -1 }])
  const longest = await run(`l.write('\\x1bc\\x1b[3J' + ' '.repeat(200000) + 'x'); while (l.waiting) await new Promise((r) => setTimeout(r, 5)); let most = 0; for (const s of ['\\\\s+$', '.*error.*', '.* .*b', '( +)+$']) { const a = performance.now(); l.find(s, { pattern: true }); most = Math.max(most, performance.now() - a); await ended() } l.close(); return most`)
  ok('a pattern on one endless line does not hold the page', longest < 400, longest)

  // Moving
  await run(`t.write('\\x1bc\\x1b[3J' + Array.from({ length: 200 }, (_, i) => 'row ' + i).join('\\r\\n')); await t.debug.drawNow(); t.scrollPages(-2)`); await run('await t.debug.drawNow()')
  const top = () => run('return Number(t.debug.rowText(0).slice(4))'), at = await top()
  await run('t.scrollLines(-3)'); await run('await t.debug.drawNow()')
  ok('scrolls by pages and lines', !await run('return t.following') && await top() === at - 3, [at, await top()])
  await is('tells once that the view left the newest output', `return t.heard('Following')`, [false])
  await run('t.selectAll(); await t.debug.drawNow()')
  await is('selects everything, as text and as a page', `return [t.selection().split('\\n').length, t.selectionHtml().includes('row 199')]`, [200, true])
  await run('t.clearSelection(); await t.debug.drawNow()')
  await is('and tells when a selection starts and ends', `return t.heard('Selection').slice(-2)`, [true, false])
  if (!b.lacks.includes('focus')) await is('focus is told too', `t.focus(); document.activeElement.blur(); return t.heard('Focus').slice(-2)`, [true, false])
  if (await run('return !!navigator.gpu')) {
    const other = draw === 'gpu' ? 'rows' : 'gpu'
    await run(`await t.usePainter('${other}'); await t.debug.drawNow()`)
    await is('and tells', `return t.heard('Painter')`, [other])
    ok('changing the painter keeps the place', await run('return t.painter') === other && await top() === at - 3 && await run(`return document.querySelectorAll('#a .bt-canvas').length + document.querySelectorAll('#a .bt-rows').length`) === 1, await top())
  }

  // Rows by their number
  await is('output says when it is done, after write has returned', `const log = []; t.write('x', () => log.push('done')); t.write('', () => log.push('nothing')); log.push('returned'); await null; await null; return log`, ['returned', 'done', 'nothing'])
  await is('rows are read, selected and scrolled to by number', `t.resize(20, 5); t.write('\\x1bc\\x1b[3J' + 'ab 日'.repeat(5) + '\\r\\n' + Array.from({ length: 20 }, (_, i) => 'row ' + i).join('\\r\\n')); const { state } = t, all = [state.rows, state.top, state.cursor, state.fullScreen, state.selected, t.row(1), t.row(99)]
    t.select({ row: 3, col: 4 }, { row: 4, col: 2 }); t.toRow(2); all.push(t.selection(), t.state.selected, t.state.top); await t.debug.drawNow(); return [...all, t.heard('Scroll').at(-1)]`,
    [22, 17, { row: 21, col: 6 }, false, null, { text: 'ab 日', columns: [0, 1, 2, 3, 5], wrapped: true }, null, '1\nrow', { from: { row: 3, col: 4 }, to: { row: 4, col: 2 } }, 2, 2])
  await is('clearing leaves the cursor’s row, and follows', `t.write('\\x1b[2D'); t.clear(); await t.debug.drawNow(); const s = t.state; t.write('!'); return [t.text().trim(), s.rows, s.top, s.cursor, t.following]`, ['row !9', 5, 0, { row: 0, col: 4 }, true])
  await is('and numbers start anew', `t.write('\\r\\n'.repeat(40)); t.toRow(1); await t.debug.drawNow(); const all = [t.state.top, t.heard('Scroll').at(-1)]; t.toLatest(); return all`, [1, 1])

  // Screen readers
  await run(`t.write('\\x1bc'); await new Promise((r) => setTimeout(r, 700)); for (let i = 0; i < 9; i++) t.write('\\r\\n' + String.fromCharCode(97 + i).repeat(t.size.cols - 1))`); await b.soon(`document.querySelector('.bt-said').textContent.includes('iiii')`)
  ok('a lot of new output is heard whole', await run(`const s = document.querySelector('.bt-said').textContent; return s.includes('aaaa') && s.includes('iiii')`), await run(`return document.querySelector('.bt-said').textContent.length`))

  // Starting. A font that never comes and a graphics card that takes long.
  const s = await open('test/page.html', { width: 700, height: 500 })
  await s.run(`document.fonts.load = () => new Promise(() => {}); if (navigator.gpu) { const ask = GPU.prototype.requestAdapter; GPU.prototype.requestAdapter = async function (o) { await new Promise((r) => { window.goOn = r }); return ask.call(this, o) } }`)
  await s.run(`window.t = await open_('a'); t.write('early'); while (!t.debug.stats.draws) await new Promise(requestAnimationFrame)`)
  ok('the first text waits for neither', await s.run(`return t.painter === 'rows' && document.querySelector('#a .bt-rows').textContent.includes('early')`))
  await s.run('window.goOn?.()')
  ok('WebGPU takes over when it is ready, and says so', draw === 'rows' || await s.soon(`t.painter === 'gpu' && t.heard('Painter').join() === 'gpu' && t.debug.rowText(0).trim() === 'early' && !document.querySelector('#a .bt-rows')`))
  await s.close?.()
  const e = await open('test/page.html', { width: 700, height: 500 })
  const late = await e.run(`
    const { preload } = await import('/web/preload.js?ahead'), asked = () => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\\.(js|wasm)/.test(n))
    await preload()
    const before = asked()
    window.t = await open_('a')
    return [before.filter((n) => n.endsWith('.wasm')).length, asked().slice(before.length)]`)
  ok('after preload() a terminal has nothing left to fetch', JSON.stringify(late) === '[1,[]]', late)

  // Keys that belong to the browser. It gets those that nobody has stopped.
  const k = await open('test/page.html', { width: 700, height: 500 })
  await k.run(`window.t = await open_('a', { painter: '${draw}' }); t.write('some words'); await t.debug.drawNow(); t.focus()
    window.left = []; addEventListener('keydown', (e) => { if (!/^(Control|Shift)$/.test(e.key)) { left.push(e.key + (e.defaultPrevented ? ' taken' : '')); if (e.key !== 'Insert') e.preventDefault() } })`)
  for (const [name, held] of [['-', CTRL], ['=', CTRL], ['1', CTRL], ['R', CTRL | SHIFT], ['I', CTRL | SHIFT], ['a', CTRL]]) await k.key(name, held)
  const keys = await k.run(`return [left.map((x) => x.toLowerCase()).join(), t.heard('Data').join('')]`)
  ok('zoom, reload and the like stay with the browser', keys[0] === '-,=,1,r,i,a taken' && keys[1] === '\x01', keys)
  await k.run('t.selectAll()'); await k.key('Insert', CTRL); await k.run('t.clearSelection()'); await k.key('Insert', SHIFT)
  if (!k.lacks.includes('insert')) ok('Ctrl+Insert copies and Shift+Insert pastes', await k.soon(`t.heard('Data').join('') === '\\x01some words'`), await k.run(`return [left, t.heard('Data')]`))
  await k.run(`t.write('\\x1b[>1u')`); await k.key('Insert', SHIFT)
  ok('but a program that knows such keys gets them', await k.soon(`t.heard('Data').at(-1) === '\\x1b[2;2~'`), await k.run(`return t.heard('Data')`))

  // The wheel, for programs that take the mouse and for those that don't.
  const turns = async (setup, deltas, deltaMode = 0) => k.run(`t.write('\\x1b[<u\\x1b[?1000;1006;1049l${setup}'); await t.debug.drawNow(); const n = t.heard('Data').length, h = parseFloat(getComputedStyle(t.element).getPropertyValue('--bt-h'))
    for (const deltaY of ${deltas}) t.debug.pane.dispatchEvent(new WheelEvent('wheel', { deltaY, deltaMode: ${deltaMode}, clientX: 60, clientY: 60, bubbles: true, cancelable: true })); return [t.heard('Data').slice(n).join('').split(/(?=\\x1b)/).filter(Boolean).length, t.state.wantsMouse].join()`)
  const takes = '\\x1b[?1000;1006h', full = '\\x1b[?1049h', rows6 = '[h * 6 + 1]'
  const notches = async () => [await turns(takes, '[100]'), await turns(takes, '[120, 120, 120]'), await turns(takes, '[-57, -57]'), await turns(takes, '[240]'), await turns(takes, '[3, 3]', 1)].join(' ')
  const each = '1,true 3,true 2,true 2,true 2,true'
  ok('each notch of a wheel is one report', await notches() === each, await notches())
  ok('a trackpad gives one for three rows', await turns(takes, 'Array(12).fill(h / 2 + 0.01)') === '2,true')
  await k.run('t.setOptions({ wheelRows: 1 })'); ok('whatever a program makes of a report', await notches() === each, await notches())
  ok('others get arrow keys', await turns(full, rows6) === '6,false', await turns(full, rows6))
  await k.run('t.setOptions({ wheelArrows: false })'); ok('unless the host is against it', await turns(full, rows6) === '0,false' && await turns(full + takes, '[100]') === '1,true')
  ok('a turn has some length', await k.run('try { t.setOptions({ wheelRows: 0 }) } catch (e) { return e.constructor.name }') === 'TypeError')

  // A part of a font that comes while the page is laid out anew, as when a phone is turned.
  const fits = await k.run(`const said = []; t.setOptions({ autofit: false, onFit: (s) => said.push([s.cols, s.rows].join('x')) }); await new Promise((r) => setTimeout(r, 100)); said.length = 0
    const el = document.getElementById('a'), was = el.getBoundingClientRect()
    el.style.width = was.width / 2 + 'px'; document.fonts.dispatchEvent(new Event('loadingdone')); el.style.height = was.height / 2 + 'px'
    await new Promise((r) => setTimeout(r, 200)); const turned = said.splice(0)
    t.setOptions({ fontFamily: 'Late, "Open Mono"' }); await new Promise((r) => setTimeout(r, 100)); said.length = 0
    document.fonts.add(await new FontFace('Late', 'url(/test/joins.woff2)').load()); document.fonts.dispatchEvent(new Event('loadingdone')); await new Promise((r) => setTimeout(r, 100)); return [turned, said.length]`)
  ok('a font that changes no cell makes no size of its own', fits[0].length === 1, fits)
  await k.close?.()

  // Two, and the end
  await run(`window.u = await open_('b', { painter: '${draw}' }); t.write('\\x1bcfirst'); u.write('second'); await u.debug.drawNow()`)
  await is('two terminals keep apart', `return [t.debug.rowText(0).trim(), u.debug.rowText(0).trim()]`, ['first', 'second'])
  await run(`t.write('\\x1b[?1000h'); t.close(); t.close(); t.write('x'); t.closed_ = 1`)
  await b.hover([60, 60]); await click([60, 60])
  await run(`dispatchEvent(new Event('resize')); await u.debug.drawNow()`)
  await is('closing one takes it away and leaves the other', `u.write('!'); return [document.querySelectorAll('#a *').length, u.debug.rowText(0).trim()]`, [0, 'second!'])

  // Once the core has crashed, Blood lets nobody call it again.
  const dead = await open('test/page.html', { width: 700, height: 500 })
  await dead.run(`const make = WebAssembly.instantiate; WebAssembly.instantiate = async (...a) => { const { exports } = await make(...a), over = { ...exports }
      for (const k in exports) if (typeof exports[k] === 'function') over[k] = (...v) => { if (window.over) throw new WebAssembly.RuntimeError('unreachable'); return exports[k](...v) }
      return { exports: over } }
    window.t = await open_('a', { painter: '${draw}' }); t.write('some text 12'); await t.debug.drawNow(); t.find('\\\\d+', { pattern: true }); await new Promise((r) => setTimeout(r, 300))`)
  ok('a crashed terminal can be closed', await dead.run(`window.over = true; try { t.close() } catch (e) { return String(e) } return document.querySelectorAll('#a *').length`) === 0, await dead.run(`return document.querySelectorAll('#a *').length`))
  await dead.close?.()

  // Closed ones leave nothing behind, also while others go on. Only Chromium lets a test ask for that.
  if (!b.lacks.includes('memory')) {
    const m = await open('test/page.html', { width: 700, height: 500 })
    await m.run(`window.stays = await open_('b', { painter: '${draw}' }); window.gone = []
      for (let i = 0; i < 6; i++) { const t = await open_('a', { painter: '${draw}' }); t.write('some text'); await t.debug.drawNow(); gone.push(new WeakRef(t.debug.pane)); t.close() }`)
    let left = 6
    for (let i = 0; i < 10 && left > 1; i++) { await sleep(100); await m.cmd('HeapProfiler.collectGarbage'); left = await m.run('return gone.filter((r) => r.deref()).length') }
    ok('closed terminals give their memory back', left <= 1, left)
    await m.close?.()
  }

  // A graphics card can go away at any time, for instance when a computer wakes up.
  if (draw === 'gpu') {
    const c = await open('test/page.html', { width: 700, height: 500 })
    await c.run(`window.cards = []; const ask = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...a) { const d = await ask.apply(this, a); cards.push(d); return d }
      window.t = await open_('a', { painter: 'gpu' }); window.u = await open_('b', { painter: 'gpu' }); const shut = await open_('a', { painter: 'gpu' }); shut.close(); t.write('one'); u.write('two'); await t.debug.drawNow(); await u.debug.drawNow()`)
    ok('terminals share one graphics device', await c.run('return cards.length') === 1)
    await c.run('cards[0].destroy()')
    ok('after it is lost all of them draw again, with a new one', await c.soon(`cards.length === 2 && ['#a', '#b'].every((id) => document.querySelectorAll(id + ' canvas.bt-canvas').length === 1) && t.painter === 'gpu' && u.painter === 'gpu'`), await c.run(`return [cards.length, t.painter, u.painter, document.querySelectorAll('canvas.bt-canvas').length]`))
    await c.run('await t.debug.drawNow(); await u.debug.drawNow()')
    ok('and show their text', await c.run('return t.debug.rowText(0).trim() + u.debug.rowText(0).trim()') === 'onetwo' && !c.logs.length, c.logs)
    await c.close?.()
  }
}
