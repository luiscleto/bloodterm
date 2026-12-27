// Output and requests made to harm: the page has to stay usable. Found by an audit.
import { sleep } from './browser.mjs'
export default async ({ open, ok, draw }) => {
  const b = await open('/test/page.html', { width: 1600, height: 1000, scale: 2 }), { run } = b
  // The longest time in which the page could do nothing.
  const watch = () => run(`window.gap = 0; let last = performance.now(); window.on = true; const f = () => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; if (on) setTimeout(f, 0) }; f()`)
  const longest = () => run('on = false; return Math.round(gap)')
  const send = (text) => run(`t.write(Uint8Array.from(atob('${Buffer.from(text).toString('base64')}'), (c) => c.charCodeAt(0)))`)
  const settle = () => run(`while (t.waiting) await new Promise((r) => setTimeout(r, 20)); await t.debug.drawNow()`)
  await run(`document.getElementById('a').style.height = '1000px'; window.t = await open_('a', { painter: '${draw}' })`)

  // More at once than can be worked through in one turn.
  await watch()
  const waits = await run(`t.write('\\x1b[31mred\\x1b[0m and a few words more\\r\\n'.repeat(1600000)); t.write('after'); t.write(' and later'); return t.waiting`)
  await settle()
  const gap = await longest()
  ok('a flood of output leaves the page its turns', waits > 0 && gap < 1500, { waits, gap })
  ok('and everything is worked through in order', (await run('return t.text()')).includes('after and later'))
  await send('\x1bc')
  await floods(open, ok, draw)

  await send(`\x1b]8;;https://e.test/${'u'.repeat(15000)}\x1b\\${'x'.repeat(120000)}\x1b]8;;\x1b\\`); await settle()
  let t0 = Date.now()
  for (let i = 0; i < 12; i++) await b.hover([100 + i * 20, 300])
  await run('await t.debug.drawNow()')
  ok('moving the mouse over an endless link is quick', Date.now() - t0 < 1500 && !await run(`return document.querySelector('.bt-tip').hidden`), Date.now() - t0)
  await send('\x1bc')

  await send('\x1b_Ga=t,f=24,s=1,v=1,i=1,q=2;AAAA\x1b\\' + Array.from({ length: 8000 }, (_, i) => `\x1b_Ga=p,i=1,p=${i + 1},q=2,C=1\x1b\\`).join('')); await settle()
  t0 = Date.now(); await run('for (let i = 0; i < 5; i++) await t.debug.drawNow()')
  const canvases = await run(`return document.querySelectorAll('.bt-pictures canvas').length`)
  ok('a picture placed 8,000 times is drawn quickly, and not that often', Date.now() - t0 < 1000 && canvases > 0 && canvases <= 256, { ms: Date.now() - t0, canvases })
  await send('\x1b_Ga=d,d=A\x1b\\'); await run('await t.debug.drawNow()')
  ok('and goes when the program takes it back', await run(`return document.querySelectorAll('.bt-pictures canvas').length`) === 0)

  // More different characters than the texture used to hold.
  const { cols, rows } = await run('return t.size')
  let all = ''
  for (let i = 0; i < Math.floor(cols / 2) * rows; i++) all += String.fromCodePoint(0x4e00 + i)
  // Its fonts come one after another.
  await send(`\x1b[H${all}`); await settle()
  await run(`for (let calm = 0; calm < 20; calm = document.fonts.status === 'loaded' ? calm + 1 : 0) await new Promise((r) => setTimeout(r, 20)); await t.debug.drawNow()`)
  t0 = Date.now(); await run('for (let i = 0; i < 5; i++) await t.debug.drawNow()')
  ok('a screen in which every character is another one is drawn, quickly', Date.now() - t0 < 1500 && !b.logs.some((l) => /outside|WebGPU|GPUValidation/i.test(l)), { ms: Date.now() - t0, logs: b.logs.slice(0, 2) })
  if (draw === 'gpu') {
    // The last row must have ink.
    const r = await run(`const p = t.debug.pane.getBoundingClientRect(), h = parseFloat(getComputedStyle(t.element).getPropertyValue('--bt-h')); return { x: p.x, y: p.y + (t.size.rows - 1) * h, width: 400, height: h, scale: 1 }`)
    const shot = await b.cmd('Page.captureScreenshot', { format: 'png', clip: r })
    const ink = await run(`const i = await createImageBitmap(new Blob([Uint8Array.from(atob('${shot.data}'), (c) => c.charCodeAt(0))])); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 120) n++; return n`)
    ok('down to the last row', ink > 500, { ink, bytes: shot.data.length })
  }

  await send(`\x1bc\x1b]8;;https://accounts.example.com.${'a'.repeat(160)}.evil.test/login\x1b\\Sign in to example.com\x1b]8;;\x1b\\\r\n\x1b]8;;https://bank.test@a.test/\u202egnp.exe\x1b\\two\x1b]8;;\x1b\\`); await settle()
  const at = await run(`const r = t.debug.pane.getBoundingClientRect(); return [r.x + 30, r.y + 8]`)
  await b.hover([at[0], at[1] + 200]); await b.hover(at); await b.soon(`!document.querySelector('.bt-tip').hidden`)
  const tip = await run(`const el = document.querySelector('.bt-tip b'), r = el.getBoundingClientRect(), f = t.element.getBoundingClientRect(), p = el.parentNode; return { text: el.textContent, whole: r.right <= f.right && r.top >= f.top && r.bottom <= f.bottom + 1 && p.scrollHeight <= p.clientHeight + 1 }`)
  ok("a link's server is shown whole, however long its name", tip.text.endsWith('.evil.test') && tip.whole, tip)
  await b.hover([at[0], at[1] + 18]); await b.soon(`document.querySelector('.bt-tip').textContent.includes('a.test')`)
  const two = await run(`return document.querySelector('.bt-tip').textContent`)
  ok("a name before an @ and characters that turn text around don't mislead", two === 'https://a.test/%E2%80%AEgnp.exe', two)

  await send('\x1b]22;none\x1b\\')
  ok("a program can't hide the mouse", await run('return t.debug.pane.style.cursor') === '')
}

// Several terminals with more output than can be worked through at once.
async function floods(open, ok, draw) {
  const b = await open('/test/page.html', { width: 900, height: 600 }), { run } = b
  b.expects = /on purpose|^THROWN onData@/
  await run(`document.body.append(Object.assign(document.createElement('div'), { id: 'c' }))
    window.later = setTimeout.bind(window); window.lines = new TextEncoder().encode('\\x1b[32mINFO\\x1b[0m a few words more\\r\\n'.repeat(1000000))
    window.ended = async (...all) => { const t0 = performance.now(); while (all.some((t) => t.waiting) && performance.now() - t0 < 20000) await new Promise((r) => later(r, 5)); return all.every((t) => !t.waiting && t.text(0).includes('the end')) }
    for (const id of ['a', 'b', 'c']) window[id + '_'] = await open_(id, { painter: '${draw}', ...(id === 'a' && { onData() { throw Error('on purpose') } }) })`)
  const gaps = await run(`const gaps = []; let last = 0, on = true; const f = (now) => { if (last) gaps.push(now - last); last = now; if (on) requestAnimationFrame(f) }; requestAnimationFrame(f)
    for (const t of [a_, b_, c_]) { t.write(lines); t.write('the end') }
    const all = await ended(a_, b_, c_); on = false; return all && gaps.sort((x, y) => x - y)`)
  ok('three floods end, and leave the page its pictures', gaps && gaps.length > 5 && gaps[gaps.length >> 1] < 60, gaps && { pictures: gaps.length, usual: gaps[gaps.length >> 1], longest: gaps.at(-1) })
  // A browser draws nothing on a page that isn't seen, and holds its timers back.
  const unseen = await run(`const { setTimeout, requestAnimationFrame } = window; window.setTimeout = window.requestAnimationFrame = () => 0; Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    for (const t of [b_, c_]) { t.write('\\x1bc'); t.write(lines); t.write('the end') }
    const all = await ended(b_, c_); Object.assign(window, { setTimeout, requestAnimationFrame }); delete document.hidden; return all`)
  ok('they end too where nobody sees them', unseen)
  const after = await run(`for (const t of [a_, b_, c_]) { t.write('\\x1bc'); t.write(lines) }
    a_.write('\\x1b[c'.repeat(3)); for (const t of [a_, b_]) t.write('the end')
    const had = c_.waiting; c_.close(); const left = [had > 0, c_.waiting, b_.waiting > 0]
    const saved = new TextDecoder().decode(b_.save({ history: 0 })); return [...left, b_.waiting, saved.includes('the end'), await ended(a_, b_)]`)
  ok('one that is closed, saved or whose host throws holds up no other', JSON.stringify(after) === '[true,0,true,0,true,true]', after)
  await run('a_.close(); b_.close()')
}
