// Uses the demo page as a person would: fingers, handles, a mouse, keyboards and input methods.
// node test/touch.mjs URL gpu|rows
import { browse, sleep } from './browser.mjs'
const [, , base = 'http://127.0.0.1:8790/demo/', draw = 'gpu'] = process.argv
let bad = 0
const ok = (what, yes, more = '') => { console.log(`${yes ? 'ok ' : 'BAD'} ${draw} ${what}${yes ? '' : `  ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); if (!yes) bad++ }
const b = await browse(`${base}?draw=${draw === 'none' ? 'auto' : draw}&show=log`, { width: 390, height: 760, scale: 2, touch: true, gpu: draw !== 'none' })
const { run, until, finger } = b
const show = async (s) => { await run(`const e = document.getElementById('sample'); e.value = '${s}'; e.onchange()`); await sleep(350) }
// Text of a row of the view, its place on the page, and the box typed on.
const topRow = () => run(`const h = parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h')); return { y: term.debug.pane.scrollTop % h, t: term.debug.rowText(0) }`)
const box = (sel) => run(`const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, on: !document.querySelector('${sel}').hidden }`)
const swipe = b.swipe
try {
  await until('window.ready')
  await run(`window.copied = []; navigator.clipboard.writeText = async (t) => { copied.push(t) }`)
  ok('draws as asked', await run('return term.painter') === (draw === 'none' ? 'rows' : draw))

  // Scrolling
  const pane = await box('.bt-pane'), x = 200, y = pane.y + pane.h / 2, start = await run('return term.debug.pane.scrollTop')
  await swipe(x, y - 100, 260)
  const at = await run('return term.debug.pane.scrollTop')
  await sleep(700)
  const later = await run('return term.debug.pane.scrollTop')
  ok('a swipe scrolls and glides on', start - later > 300 && at - later > 40, { start, at, later })
  ok('and shows the way back', (await box('.bt-latest')).on)
  await sleep(500)
  const before = await topRow()
  await run(`document.getElementById('flow').click()`)
  await sleep(1500)
  const during = await topRow()
  ok('the text stays in place while output arrives', before.t === during.t && Math.abs(before.y - during.y) < 1, { before, during, s: await run('return term.debug.state()') })
  ok('also when old rows are dropped', await run(`const n = term.debug.state().dropped; for (let i = 0; i < 40; i++) { term.write('x\\r\\n'.repeat(200)); await new Promise(requestAnimationFrame) } return term.debug.state().dropped > n`))
  await sleep(500)
  const after = await topRow()
  ok('and then', before.t === after.t, { before, after })
  await run(`document.getElementById('flow').click(); term.toLatest()`)
  await sleep(200)

  // Selecting
  await show('line')
  await run(`term.write('\\r\\nsee /usr/share/doc/readme.txt now\\r\\nand another row of text here\\r\\n')`)
  await sleep(400)
  const cell = await run(`const s = term.debug.state(), r = term.debug.pane.getBoundingClientRect(), h = parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h')); return { x: r.x + parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-pad-x')), y: r.y, w: 8.5, h, row: s.cursorPlace }`)
  const px = (row, col) => [cell.x + (col + 0.5) * cell.w, cell.y + (row + 0.5) * cell.h]
  const row = cell.row - 2
  await finger('touchStart', ...px(row, 10)); await sleep(600); await finger('touchEnd'); await sleep(150)
  ok('a long press selects a whole path', await run('return term.selection()') === '/usr/share/doc/readme.txt', await run('return term.selection()'))
  ok('with handles and buttons', (await box('.bt-handle.first')).on && (await box('.bt-handle.last')).on && (await box('.bt-bar')).on)
  ok('without opening the keyboard', !await run(`return document.activeElement.matches('.bt-typing')`))
  if (draw !== 'none') await b.shot(new URL(`./out/pick-${draw}.png`, import.meta.url).pathname)
  const drag = async (sel, rows, cols) => { const r = await box(sel), from = [r.x + 22, r.y + 12], to = [from[0] + cols * cell.w, from[1] + rows * cell.h]; await finger('touchStart', ...from); for (let i = 1; i <= 6; i++) { await finger('touchMove', from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6); await sleep(16) } await finger('touchEnd'); await sleep(120) }
  await drag('.bt-handle.last', 1, 10 - 28)
  ok('the last handle extends over rows', await run('return term.selection()') === '/usr/share/doc/readme.txt now\nand another', await run('return term.selection()'))
  await drag('.bt-handle.first', 1, 0)
  ok('the first handle shortens', await run('return term.selection()') === 'another', await run('return term.selection()'))
  const copy = await box('.bt-bar button')
  await finger('touchStart', copy.x + 10, copy.y + 10); await finger('touchEnd'); await sleep(200)
  ok('Copy copies and closes', JSON.stringify(await run('return copied')) === '["another"]' && !(await box('.bt-bar')).on, await run('return copied'))
  await finger('touchStart', ...px(row, 10)); await sleep(550); await finger('touchMove', ...px(row, 20)); await finger('touchMove', ...px(row, 32)); await finger('touchEnd'); await sleep(100)
  ok('a long press that goes on extends it', (await run('return term.selection()')).startsWith('/usr/share/doc/readme.txt n'), await run('return term.selection()'))
  await finger('touchStart', ...px(row + 3, 10)); await finger('touchEnd'); await sleep(100)
  ok('a tap clears it', await run('return term.selection()') === '' && !await run(`return document.activeElement.matches('.bt-typing')`))
  await finger('touchStart', ...px(row + 3, 10)); await finger('touchEnd'); await sleep(100)
  ok('a tap opens the keyboard', await run(`return document.activeElement.matches('.bt-typing')`))

  // Typing. The sample repeats what it gets, so the row under the prompt tells.
  const typed = async () => { await sleep(60); return (await run(`return [...document.querySelectorAll('.bt-row')].map((e) => e.textContent).filter((t) => t.startsWith('type ›')).at(-1) ?? ''`)).replace(/^type ›\s?/, '').trimEnd() }
  const settle = () => sleep(300)
  await b.cmd('Input.insertText', { text: 'hello' }); await settle()
  ok('text from a phone keyboard', await typed() === 'hello', await typed())
  await b.key('Backspace', 'Backspace', 8); await settle()
  ok('Backspace', await typed() === 'hell', await typed())
  await run(`document.execCommand('delete')`); await settle()
  ok('a phone\'s Backspace, which is no key', await typed() === 'hel', await typed())
  await b.cmd('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 })
  await b.cmd('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 }); await sleep(50)
  const comp = await box('.bt-composing'), cur = await box('.bt-cursor')
  ok('Japanese shows while it is composed, at the cursor, and isn\'t sent yet', await run(`return document.querySelector('.bt-composing').textContent`) === 'にほん' && comp.on && Math.abs(comp.x - cur.x) < 2 && Math.abs(comp.y - cur.y) < 2 && await typed() === 'hel', { comp, cur })
  await b.cmd('Input.insertText', { text: '日本' }); await settle()
  ok('and is sent once when finished', await typed() === 'hel日本', await typed())
  await b.cmd('Input.insertText', { text: '👩‍💻' }); await settle()
  ok('an emoji of several characters', await typed() === 'hel日本👩‍💻', await typed())
  await run(`const d = new DataTransfer(); d.setData('text/plain', 'a\\nb'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))`); await settle()
  ok('a paste', await typed() === 'hel日本👩‍💻a b', await typed())
  await run(`document.querySelector('[data-held="4"]').click()`)
  await b.cmd('Input.insertText', { text: 'c' }); await settle()
  ok('Ctrl from a button, then a letter', await run(`return [...document.querySelectorAll('.bt-row')].some((e) => e.textContent.includes('key \\\\u0003'))`))

  // Inside a program
  await show('pager')
  await swipe(x, y + 100, -200)
  await sleep(120)
  const line1 = async () => Number((await topRow()).t.match(/\d+/)?.[0])
  const l1 = await line1()
  await sleep(900)
  const l2 = await line1()
  ok('a swipe scrolls inside a program, and glides', l1 >= 10 && l2 > l1, { l1, l2 })

  // A screen reader
  await show('wide')
  await sleep(500)
  const tree = (await b.cmd('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored)
  const names = tree.map((n) => `${n.role?.value}:${n.name?.value ?? ''}`)
  ok('a screen reader finds the rows', names.some((n) => n.includes('中文終端機')) && names.some((n) => n === 'list:Output') && names.filter((n) => n.startsWith('listitem')).length > 10, names.slice(0, 30))
  ok('and a named input', names.includes('textbox:Terminal input'))
  await run(`document.querySelector('.bt-said').textContent = ''; term.write('\\r\\nnew output\\r\\n')`); await sleep(1900)
  ok('and hears new rows', (await run(`return document.querySelector('.bt-said').textContent`)).includes('new output'), await run(`return document.querySelector('.bt-said').textContent`))

  // More columns than fit
  await run('term.setOptions({ autofit: false }); term.resize(120, 30); term.write("\\x1b[H\\x1b[2J" + "0123456789".repeat(12))'); await sleep(200)
  await finger('touchStart', 300, y); for (let i = 1; i < 8; i++) { await finger('touchMove', 300 - i * 25, y); await sleep(12) } await finger('touchEnd'); await sleep(300)
  ok('a wider terminal moves sideways', await run('return term.debug.pane.scrollLeft') > 80)
  ok('nothing went wrong on the page', !b.logs.some((l) => /THROWN|error/i.test(l) && !/404/.test(l)), b.logs.slice(0, 5))
} catch (e) { ok(String(e).slice(0, 600), false, b.logs.slice(0, 5)) } finally { await b.close() }
console.log(bad ? `${bad} BAD` : `all right with ${draw}`)
process.exit(bad ? 1 : 0)
