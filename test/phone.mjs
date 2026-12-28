// A phone, used with fingers and its keyboard: scrolling, selecting, links, typing, programs, and
// what a screen reader finds.
import { sleep } from './browser.mjs'
export default async ({ open, ok, draw }) => {
  const p = await open(draw === 'gpu' ? '/?draw=gpu' : '/', { width: 390, height: 760, scale: 2, touch: true }), { run, does, tap, find, button, soon, still, middle } = p
  const typing = () => run(`return document.activeElement.matches('.bt-typing')`), picked = () => run('return term.selection()')
  ok('it draws as this browser can', await run('return term.painter') === draw)
  await button('help')
  ok('a button runs a command, without the keyboard', await p.shows('a minefield to tap on') && !await typing())
  ok('nothing is wider than the screen', await run('return document.documentElement.scrollWidth <= innerWidth'))
  await tap(await p.cell(20, 20))
  ok('a tap opens the keyboard', await typing())
  await run(`document.activeElement.blur(); window.copied = []; navigator.clipboard.writeText = async (t) => { copied.push(t) }`)

  // Scrolling, once more has been written than is kept.
  await does('bench')
  const top = () => run('return term.debug.pane.scrollTop'), start = await top(), middleOf = await middle('.bt-pane')
  await p.swipe(middleOf, 0, 200)
  const left = await top()
  await still()
  ok('a swipe scrolls and glides on', start - left > 50 && left - await top() > 10, [start, left, await top()])
  ok('and shows the way back', await middle('.bt-latest'))
  // Not with `does`, which would clear all that.
  await run(`term.type('tail -f log.txt'); term.key('Enter')`); await p.until(`shell.state === 'program' && term.following`); await p.swipe(middleOf, 0, 200)
  ok('one can scroll away while output arrives', await soon('!term.following')); await still()
  // The first row in view, and how far it sticks out above.
  const view = () => run(`const h = parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h')); return { row: term.debug.rowText(0), y: term.debug.pane.scrollTop % h, dropped: term.debug.state().dropped }`)
  const was = await view()
  // Fewer than are kept, so that the row in view isn't among those that go.
  await run(`for (let i = 0; i < 30; i++) { term.write('more\\r\\n'.repeat(300)); await new Promise(requestAnimationFrame) }`)
  const is = await view()
  ok('the text stays in place while output arrives and old rows go', was.row === is.row && Math.abs(was.y - is.y) < 1 && is.dropped > was.dropped + 1000, { was, is })
  await tap(await middle('.bt-latest')); ok('a tap goes to the newest', await soon('term.following'))
  await button('stop')

  // Two fingers change the text's size.
  await run(`window.sizes = []; term.setOptions({ onSize: (s) => { sizes.push(s.cols); shell.size?.(s) } }); term.scrollLines(-40)`); await still()
  const before = await run('return [term.size.cols, term.debug.rowText(1)]')
  await p.pinch(middleOf, 100, 150)
  const larger = await run(`return { cols: term.size.cols, px: getComputedStyle(term.element).fontSize, text: term.debug.rowText(0) + term.debug.rowText(1) + term.debug.rowText(2), sizes, page: visualViewport.scale }`)
  ok('two fingers make the text larger, and lines wrap anew', larger.px === '21px' && larger.cols < before[0] && larger.page === 1, larger)
  ok('the text in view stays', larger.text.replace(/\s/g, '').includes(before[1].slice(0, 12).replace(/\s/g, '')), [before, larger.text])
  ok('the program hears only of the last size', larger.sizes.length === 1 && larger.sizes[0] === larger.cols, larger.sizes)
  await p.pinch(middleOf, 150, 100); ok('and smaller again', await run('return term.size.cols') === before[0])
  await run('term.toLatest()'); await still()
  let away
  await p.pinch(middleOf, 100, 150, async () => { await run('await term.debug.drawNow()'); away = await run('const e = term.debug.pane; return e.scrollHeight - e.scrollTop - e.clientHeight') })
  ok('at the end it stays there while they move', away < 2, away)
  await p.pinch(middleOf, 150, 100)

  // Search in a narrow terminal
  await button('Find'); await p.type('took'); await soon(`document.querySelector('.bt-find output').value`)
  const boxes = await run(`return [...document.querySelector('.bt-find').children].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] })`)
  const clash = boxes.some((a, i) => boxes.some((b, j) => j > i && a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1))
  ok('nothing in the search bar overlaps, and there is room to type', !clash && boxes[0][2] - boxes[0][0] > 150 && boxes.every((r) => r[2] <= 390) && new Set(boxes.slice(2, 7).map((r) => r[1])).size === 1, boxes)
  await button('✕')

  // Selecting
  await does('cat readme.txt')
  // Right after scrolling, a touch would only stop the text.
  const press = async (at, to) => { await sleep(150); await p.finger('touchStart', at); ok('a long press selects', await soon('term.selection()')); if (to) await p.finger('touchMove', to); await p.finger('touchEnd') }
  await press(await find('github:luiscleto', 3))
  ok('a whole path', await picked() === 'github:luiscleto/bloodterm', await picked())
  ok('without opening the keyboard', !await typing())
  // Pulls a handle as far as it is from one character to another.
  const pull = async (which, [x0, y0], [x1, y1]) => { await soon(`!document.querySelector('.bt-handle.${which}').hidden`); const [x, y] = await middle(`.bt-handle.${which}`); await p.pull([x, y], [x + x1 - x0, y + y1 - y0]); await p.drawn() }
  await pull('last', await find('github:luiscleto', 25), await find('https://github.com', 7))
  ok('the last handle extends over rows', /^github:luiscleto\/bloodterm\n+https:\/\/$/.test(await picked()), await picked())
  await pull('first', await find('github:luiscleto'), await find('https://github.com'))
  ok('the first handle shortens', /^https?:\/\/$/.test(await picked()), await picked())
  // A page with swipes of its own, such as a panel, leaves alone what is already used.
  await run(`window.free = []; for (const k of ['touchstart', 'touchmove']) addEventListener(k, (e) => { if (!e.defaultPrevented) free.push(k) })`)
  { const [x, y] = await middle('.bt-handle.last'); await p.pull([x, y], [x - 60, y]); const free = await run('return free'); ok('a page is told that a finger on a handle is taken', !free.length, free); await p.pull([x - 60, y], [x, y]) }
  await button('Copy')
  ok('Copy copies and closes', await soon('copied.length') && (await run('return copied[0]')).startsWith('http') && await soon(`document.querySelector('.bt-handle.last').hidden`), await run('return copied'))
  await press(await find('engine reads', 1), await find('send, byte', 2))
  ok('a long press that goes on extends it', /^engine reads what\s+programs send?$/.test(await picked()), await picked())
  await tap(await find('byte by byte'))
  ok('a tap clears it, and does nothing else', await picked() === '' && !await typing())

  // Chrome sends a held finger's menu only this way: it takes the focus from the box for typing.
  await run(`term.focus(); window.focus_ = []; term.setOptions({ onFocus: (on) => focus_.push(on) }); term.write('\\x1b[?1004h')`)
  await p.cmd('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' }); await run(`window.menus = 0; addEventListener('contextmenu', () => menus++, true)`)
  const hold = (type, [x, y]) => Promise.race([p.cmd('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'left', buttons: 1, clickCount: 1 }).catch(() => {}), sleep(200)]), word = await find('engine reads', 1)
  await hold('mousePressed', word); ok('holding a finger brings the menu', await soon('menus === 1'))
  ok('and leaves the keyboard open, unnoticed', await typing() && await picked() === 'engine' && await run('return focus_.length') === 0, [await picked(), await run('return focus_')])
  await run(`document.querySelector('main').style.height = '500px'`); await soon('term.debug.pane.clientHeight < 450'); await hold('mouseMoved', [word[0] + 90, word[1] + 60])
  ok('another size under the finger selects nothing else', await picked() === 'engine', await picked())
  await hold('mouseReleased', [word[0] + 90, word[1] + 60]); await p.cmd('Emulation.setEmitTouchEventsForMouse', { enabled: false }); await p.cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await run(`document.querySelector('main').style.height = ''; term.clearSelection(); term.write('\\x1b[?1004l'); term.setOptions({ onFocus: undefined }); document.activeElement.blur()`); await p.drawn()

  // Links are asked about first.
  await does('links')
  await tap(await find('src/main.blood', 3))
  ok('a tapped link shows where it leads', await soon(`document.querySelector('.bt-card').textContent.includes('src/main.blood:12:3')`))
  await sleep(500); await button('Open')
  ok('and opens then', await soon(`document.getElementById('note').textContent.includes('would open src/main.blood:12:3')`))

  // One that a program broke over lines, from its second half.
  await run(`const n = term.size.cols - 4, a = 'https://a.test/' + 'y2-'.repeat(40); term.write('\\x1b[2J\\x1b[H* ' + a.slice(0, n) + '\\r\\n  ' + a.slice(n, n + 13) + 'z=1 and more\\r\\n'); window.whole = a.slice(0, n + 13) + 'z=1'`); await p.drawn()
  await tap(await p.cell(1, 6))
  ok('an address broken over lines is asked about whole', await soon(`document.querySelector('.bt-address').textContent === whole`), await run(`return [document.querySelector('.bt-address').textContent, whole]`))
  // A second tap that came down too soon doesn't count, however long the finger stays.
  await run(`window.wrote = null; navigator.clipboard.writeText = async (x) => { window.wrote = x }`)
  const early = await middle('.bt-card button:last-child'); await p.finger('touchStart', early); await sleep(750); await p.finger('touchEnd'); await sleep(150)
  ok('a finger that landed too soon and stayed copies nothing', await run(`return wrote === null && !document.querySelector('.bt-card').hidden`), await run('return window.wrote'))
  await run(`document.querySelector('.bt-card button:last-child').click()`); ok('a click without a finger counts', await soon('window.wrote === whole')); await run('window.wrote = null'); await sleep(650)
  await tap(await p.cell(1, 6)); await soon(`!document.querySelector('.bt-card').hidden`); await sleep(650); await button('Copy')
  ok('and copied whole', await soon('window.wrote === whole'), await run('return window.wrote'))
  // It ends at the edge, and below is a word: nobody can tell, so both are there.
  const rows = () => run(`return [...document.querySelectorAll('.bt-reading')].map((e) => e.querySelector('.bt-address').textContent + '|' + (e.querySelector('mark')?.textContent ?? ''))`)
  const edgy = (next) => run(`const n = term.size.cols, a = 'https://a.test/'.padEnd(n - 6, 'y'); term.write('\\x1b[2J\\x1b[H' + 'Link: ' + a + '\\r\\n${next}\\r\\n'); window.edge = a`).then(() => p.drawn())
  await edgy('Hold it'); await sleep(650); await tap(await p.cell(0, 12)); await soon(`!document.querySelector('.bt-card').hidden`)
  ok('both readings of an address are offered, the likelier one first', `${await rows()}` === await run(`return [edge + '|', edge + 'Hold|Hold'].join()`), await rows())
  await sleep(650); await tap(await run(`const r = document.querySelectorAll('.bt-reading')[1].lastElementChild.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`))
  ok('and the second can be taken', await soon(`window.wrote === edge + 'Hold'`), await run('return window.wrote'))
  await edgy(''); await sleep(650); await tap(await p.cell(0, 12)); await soon(`!document.querySelector('.bt-card').hidden`)
  ok('where nothing follows there is one', (await rows()).length === 1, await rows()); await tap(await p.cell(4, 12)); await sleep(650)

  // The next line can also change whose server it is. That is marked, and the rest is shown too.
  const second = (at) => run(`const r = document.querySelectorAll('.bt-reading')[1].children[${at}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`)
  await run(`const a = 'https://bank.example', n = term.size.cols; window.went = []; window.open = (u) => { went.push(u) }; term.write('\\x1b[2J\\x1b[H' + ' '.repeat(n - a.length) + a + '\\r\\n.evil.example/login?next=1 now\\r\\n')`); await p.drawn()
  await tap(await p.cell(0, await run('return term.size.cols - 5'))); await soon(`!document.querySelector('.bt-card').hidden`)
  ok('another server is marked, and nothing of the address is left out', `${await rows()}` === 'https://bank.example.evil.example/login?next=1|.evil.example,https://bank.example/|', await rows())
  await sleep(650); await tap(await second(1)); ok('Open on the second opens that one', await soon('went.length') && `${await run('return went')}` === 'https://bank.example', await run('return went')); await sleep(650)

  // Long ones differ out of sight: each shows its server and where it differs.
  await run(`const n = term.size.cols, a = 'https://long.example/'.padEnd(n * 9, 'path-'); window.long = a; term.write('\\x1b[2J\\x1b[H' + a + '\\x1b[10;1HHold it\\r\\n')`); await p.drawn()
  await tap(await p.cell(2, 5)); await soon(`!document.querySelector('.bt-card').hidden`)
  const both = await run(`return [...document.querySelectorAll('.bt-address')].map((a) => { const [b, s] = a.children, box = s.getBoundingClientRect(), m = s.querySelector('mark')?.getBoundingClientRect(), all = a.getBoundingClientRect(), h = b.getBoundingClientRect(); return { server: b.textContent, inside: h.top >= all.top && h.bottom <= all.bottom && !b.scrollTop, end: m ? m.top >= box.top - 1 && m.top < box.bottom - 8 : s.scrollTop + s.clientHeight >= s.scrollHeight - 1, mark: m ? s.querySelector('mark').textContent : '' } })`)
  ok('two long readings show their server and where they differ', both.length === 2 && both.every((x) => x.server === 'https://long.example' && x.inside && x.end) && both.some((x) => x.mark === 'Hold'), both)
  await tap(await p.cell(14, 5)); await sleep(650)
  await run(`term.write('\\x1b[2J\\x1b[H* https://bank.example@evil.example/a now\\r\\n')`); await p.drawn(); await tap(await p.cell(0, 8)); await soon(`!document.querySelector('.bt-card').hidden`)
  ok('a screen reader hears the real server first', await run(`return document.querySelector('.bt-reading').getAttribute('aria-label')`) === 'https://evil.example/a', await run(`return document.querySelector('.bt-reading').getAttribute('aria-label')`))
  await tap(await p.cell(6, 5)); await sleep(650)

  // The end of a long server name is in sight: it says whose it is.
  await run(`term.write('\\x1b[2J\\x1b[Hhttps://bank.example.' + 'abcdefghi.'.repeat(22) + 'evil.example/login\\r\\n')`); await p.drawn(); await tap(await p.cell(0, 8)); await soon(`!document.querySelector('.bt-card').hidden`)
  const ending = await run(`const a = document.querySelector('.bt-address'), t = a.querySelector('b').firstChild, r = document.createRange(); r.setStart(t, t.length - 12); r.setEnd(t, t.length); const x = r.getBoundingClientRect(), y = a.getBoundingClientRect(); return { text: r.toString(), seen: x.top >= y.top && x.bottom <= y.bottom, at: a.scrollTop }`)
  ok('the end of a long server name is in sight', ending.text === 'evil.example' && ending.seen && ending.at > 0, ending)
  await tap(await p.cell(14, 5)); await sleep(650)

  // What is at the bottom keeps out of each other's way, however long the address.
  const box = (sel) => run(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]`)
  const apart = (a, b) => !!a && !!b && (a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1])
  const reached = (sel) => run(`return [...document.querySelectorAll(${JSON.stringify(sel)})].every((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e })`)
  await run(`term.write('\\x1b[H\\x1b[2J\\x1b[3J' + 'some words\\r\\n'.repeat(60) + 'https://a.test/short\\r\\n\\r\\nhttps://a.test/' + 'long-'.repeat(30) + 'END\\r\\n' + 'some words\\r\\n'.repeat(60))`); await p.drawn(); await p.drawn()
  await run(`term.debug.pane.scrollTop = 48 * parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h'))`); await soon('!term.following'); await still(); await p.drawn()
  const low = await box('.bt-latest'), cards = []
  for (const link of ['a.test/short', 'a.test/long']) {
    const at = await find(link, 3)
    await tap(at); await soon(`!document.querySelector('.bt-card').hidden`); await sleep(650)
    const card = await box('.bt-card'), latest = await box('.bt-latest'); cards.push(card)
    ok(`the way back is above the bar of ${link}, and both can be tapped`, card[1] - latest[3] >= 4 && card[1] - latest[3] < 20 && await reached('.bt-latest') && await reached('.bt-card button'), { card, latest })
    await run(`window.spot = null; navigator.clipboard.writeText = async (x) => { window.spot = x }`)
    const copy = await middle('.bt-card button:last-child'); await tap(copy); await sleep(400); await tap(copy); await soon('spot'); await p.drawn()
    ok('a slow double tap on Copy copies and leaves the view', (await run('return spot')).includes(link) && !await run('return term.following') && `${await box('.bt-latest')}` === `${low}`, [await run('return [spot, term.following]'), low])
    await sleep(650)
  }
  ok('the bar is higher for a long address', cards[1][1] < cards[0][1] - 10, cards)
  // A word whose own bar would come to lie on the way back.
  const lay = await run(`const h = parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h')); return Math.floor((term.debug.pane.clientHeight - 6) / h)`)
  for (const up of [0, 1, 2]) {
    const at = await p.cell(lay - 1 - up, 2)
    await p.finger('touchStart', at); await sleep(520); await p.finger('touchEnd'); await soon(`!document.querySelector('.bt-stage > .bt-bar').hidden`); await sleep(160)
    const bar = await box('.bt-stage > .bt-bar'), latest = await box('.bt-latest')
    ok(`the bar of a selection ${up} rows from the bottom keeps clear of it`, await picked() && apart(bar, latest), { bar, latest, picked: await picked() })
    await run('term.clearSelection()'); await p.drawn()
  }
  await tap(await middle('.bt-latest')); ok('and it still leads to the newest', await soon('term.following'))

  // Typing
  await tap(await p.cell(20, 5))
  const typed = async (what, want) => { const right = await soon(`shell.line === ${JSON.stringify(want)}`); ok(what, right, await run('return shell.line')) }
  await p.type('hello'); await p.key('Backspace'); await typed('text and Backspace', 'hell')
  await run(`document.execCommand('delete')`); await typed("a phone's Backspace, which is no key", 'hel')
  await p.cmd('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 })
  const [c, cursor] = [await middle('.bt-composing'), await middle('.bt-cursor')]
  ok("Japanese shows while it is composed, at the cursor, and isn't sent yet", await run(`return document.querySelector('.bt-composing').textContent`) === 'にほん' && c && Math.abs(c[1] - cursor[1]) < 3 && await run('return shell.line') === 'hel', [c, cursor])
  await p.type('日本'); await typed('and is sent once when finished', 'hel日本')
  await p.type('👩‍💻'); await typed('an emoji of several characters', 'hel日本👩‍💻')
  await run(`const d = new DataTransfer(); d.setData('text/plain', 'a b'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))`)
  await typed('a paste', 'hel日本👩‍💻a b')
  await button('ctrl'); await p.type('c'); await typed('Ctrl from a button, then a letter', '')
  // A suggestion takes the place of the last word, which the keyboard still knows.
  await p.type('hell '); for (const c of 'otherr') await p.type(c)
  await p.key('Backspace'); await typed('letter by letter', 'hell other')
  const known = await run(`return document.activeElement.value.length`)
  await p.cmd('Input.imeSetComposition', { text: "other's ", selectionStart: 8, selectionEnd: 8, replacementStart: Math.max(0, known - 5), replacementEnd: known }); await p.type("other's ")
  await typed('a tapped suggestion replaces the word', "hell other's ")
  await p.cmd('Input.imeSetComposition', { text: 'na', selectionStart: 2, selectionEnd: 2 }); await button('ctrl')
  await typed('a button takes what is being composed', "hell other's na")
  await p.cmd('Input.imeSetComposition', { text: 'u', selectionStart: 1, selectionEnd: 1 }); await typed('and Ctrl counts at once for a keyboard that composes', '')
  await p.type('cat n'); await button('notes/'); await button('notes/todo.txt')
  await run(`[...document.querySelectorAll('#chips button')][0].click()`)
  ok('buttons complete a line and run it', await p.shows('bleed again'), await p.text())

  // An Android keyboard, which composes every word: each letter counts at once.
  const pixel = await open('/', { width: 390, height: 760, touch: true, agent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' })
  const composes = (text) => pixel.cmd('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length }), sent = (want) => pixel.soon(`shell.line === ${JSON.stringify(want)}`)
  await pixel.run('term.focus()')
  for (const t of ['t', 'te', 'teh']) await composes(t)
  ok('letters arrive while a word is composed', await sent('teh') && !await pixel.middle('.bt-composing'), await pixel.run('return shell.line'))
  await composes('the'); ok('and are corrected with it', await sent('the'), await pixel.run('return shell.line'))
  await pixel.type('the '); await composes('ca'); await pixel.run(`term.key('Backspace')`); ok('a word is sent only once, also when a button ends it', await sent('the c'), await pixel.run('return shell.line'))
  await pixel.close()
  // What real phones sent, as recorded in reports about other terminals: letters without a key, keys that
  // never come up, accents that replace letters, and a space right behind a composed word.
  const gboard = await open('test/page.html', { width: 390, height: 760, touch: true, agent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' })
  const typedOn = (steps) => gboard.run(`
    const term = await open_('a', {}); term.focus()
    const box = document.activeElement, seg = new Intl.Segmenter(), rest = () => new Promise((r) => setTimeout(r, 5))
    const input = (type, inputType, data, isComposing) => box.dispatchEvent(new InputEvent(type, { inputType, data, isComposing, bubbles: true, composed: true, cancelable: type === 'beforeinput' }))
    const key = (type, key, keyCode) => box.dispatchEvent(Object.defineProperty(new KeyboardEvent(type, { key, bubbles: true, composed: true, cancelable: true }), 'keyCode', { value: keyCode }))
    const compose = (type, data) => box.dispatchEvent(new CompositionEvent('composition' + type, { bubbles: true, data }))
    // Takes characters away at the end, then adds some.
    const edit = (gone, data = '', kind = data ? 'insertText' : 'deleteContentBackward', composing = false) => { if (!input('beforeinput', kind, data, composing)) return; box.value = box.value.slice(0, box.value.length - gone) + data; input('input', kind, data, composing) }
    const plain = async (word) => { for (const c of word) { edit(0, c); await rest() } }
    const backspace = () => { if (key('keydown', 'Backspace', 8)) edit(1); key('keyup', 'Backspace', 8) }
    const word = async (w) => { compose('start', ''); for (let i = 1; i <= w.length; i++) { compose('update', w.slice(0, i)); edit(i - 1, w.slice(0, i), 'insertCompositionText', true); await rest() } compose('end', w); edit(0, ' '); await rest() }
    ${steps}; await rest(); await rest()
    let line = []
    for (const { segment: c } of seg.segment(term.heard('Data').join(''))) if (c === '\x7f') line.pop(); else line.push(c)
    const left = box.value.trim(); term.close(); return line.join('') + '|' + left`)
  const phones = [await typedOn(`await plain('hello')`), await typedOn(`for (const c of 'hello') { key('keydown', 'Unidentified', 229); edit(0, c); await rest() }`),
    await typedOn(`await plain('vie'); edit(1); edit(0, 'ê'); await rest(); edit(1); edit(0, 'ệ'); await rest(); await plain('t')`),
    await typedOn(`await plain('xin chao'); edit(2); edit(0, 'ào'); await rest(); backspace()`), await typedOn(`await word('xin'); await word('chào')`)]
  ok("typing recorded on phones arrives as it was meant", phones.join() === 'hello|hello,hello|hello,việt|việt,xin chà|xin chà,xin chào |xin chào', phones)
  await gboard.close()

  // Programs
  await does('less log.txt')
  const line = async () => Number((await p.text()).match(/line (\d+) of/)?.[1])
  await p.swipe(middleOf, 0, -200)
  const l1 = await line()
  ok('a swipe scrolls inside a program, and glides', l1 >= 8 && await soon(`Number(term.debug.rowText(term.size.rows - 1).match(/line (\\d+) of/)?.[1]) > ${l1}`), l1)
  ok("the phone's keyboard stays away from tapped programs", await run(`return document.querySelector('.bt-typing').inputMode`) === 'none')
  await button('quit')
  // A finger that rests before it lets go, so nothing glides.
  const rowwise = await open('test/page.html', { width: 390, height: 760, scale: 2, touch: true })
  await rowwise.run(`window.t = await open_('a', { painter: '${draw}' }); t.write('\\x1b[?1000;1006h'); await t.debug.drawNow()`)
  const at = await rowwise.run(`const r = t.debug.pane.getBoundingClientRect(); return [r.x + 60, r.y + 40, parseFloat(getComputedStyle(t.element).getPropertyValue('--bt-h'))]`)
  const reports = async (wheelRows) => { await rowwise.run(`t.setOptions({ wheelRows: ${wheelRows} }); window.n = t.heard('Data').length`); await rowwise.pull([at[0], at[1]], [at[0], at[1] + at[2] * 6 + 2]); await sleep(200); return rowwise.run(`return t.heard('Data').slice(n).join('').split(/(?=\\x1b)/).filter((x) => x.startsWith('\\x1b[<64')).length`) }
  const few = await reports(3), many = await reports(1)
  ok('a swipe turns the wheel once for as many rows as the program moves', few === 2 && many === 6, [few, many])
  // On a slow network what a glide sends could reach the shell after the key that ended the program.
  const after = async (input) => { await rowwise.swipe([at[0], at[1]], 0, 200); return rowwise.run(`const heard = () => t.heard('Data').length, n = heard(); await new Promise((r) => setTimeout(r, 80)); const glides = heard() > n; ${input}; const m = heard(); await new Promise((r) => setTimeout(r, 400)); return [glides, heard() - m].join()`) }
  const ends = [await after(''), await after(`t.key('q')`), await after(`t.type('q')`), await after(`t.paste('q')`), await after('t.stopGlide()')]
  ok('a key, typed text, a paste or the host ends the glide', /^true,[1-9]/.test(ends[0]) && ends.slice(1).join(' ') === 'true,0 true,0 true,0 true,0', ends)
  // Without the mouse they are arrow keys, and those would bring back an old command.
  await rowwise.run(`t.write('\\x1b[?1000;1006l\\x1b[?1049h'); await t.debug.drawNow()`)
  const arrows = [await after(''), await after(`t.key('q')`), await after(`t.key('c', 4)`), await after(`t.type('q')`), await after(`t.paste('q')`)]
  ok('also when it sends arrow keys', /^true,[1-9]/.test(arrows[0]) && arrows.slice(1).every((x) => x === 'true,0') && await rowwise.run(`return t.heard('Data').some((x) => /^(\\x1b(\\[|O)A)+$/.test(x))`), arrows)
  await rowwise.run('t.focus()'); await rowwise.swipe([at[0], at[1]], 0, 200); await rowwise.key('q')
  const last = await rowwise.run(`await new Promise((r) => setTimeout(r, 400)); return t.heard('Data').slice(-2)`)
  ok('and with a real key', last[1] === 'q' && last[0].endsWith('A'), last)
  await rowwise.close()
  await does('nvim')
  await p.swipe([330, middleOf[1]], -220, 0)
  ok('a wider terminal moves sideways', await soon('term.size.cols > term.fits.cols && term.debug.pane.scrollLeft > 80'), await run('return [term.size, term.fits, term.debug.pane.scrollLeft]'))
  await button('quit')
  ok('and is as wide as the screen after it', await soon('term.size.cols === term.fits.cols') && await p.shows('recording'))

  // A screen reader
  await does('emoji')
  const seen = async () => (await p.cmd('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored).map((n) => `${n.role?.value}:${n.name?.value ?? ''}`)
  await soon(`document.querySelector('.bt-mirror').textContent.includes('中文終端機')`)
  const tree = await seen()
  ok('a screen reader finds the rows and a named input', tree.some((n) => n.includes('中文終端機')) && tree.includes('list:Output') && tree.filter((n) => n.startsWith('listitem')).length > 10 && tree.includes('textbox:Terminal input'), tree.slice(0, 20))
  await does('echo new output')
  ok('and hears new rows', await soon(`document.querySelector('.bt-said').textContent.includes('new output')`))

  // The keyboard takes half of the screen.
  await p.cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 420, deviceScaleFactor: 2, mobile: true })
  await soon('term.size.rows < 20')
  ok('with the keyboard open, the line is in view', (await p.text()).endsWith('›') && await run(`return document.querySelector('.bt-cursor').getBoundingClientRect().bottom <= document.querySelector('.bt-pane').getBoundingClientRect().bottom + 1`), await p.text())

  // Output that never rests, with as many rows as are kept: the oldest go all the time.
  const q = await open('/test/page.html', { width: 390, height: 500, scale: 2, touch: true })
  const busy = await q.run(`window.t = await open_('a', { painter: '${draw}', history: 1000 }); const rows = (n) => 'some words\\r\\n'.repeat(n)
    t.write(rows(20000)); window.flow = setInterval(() => t.write(rows(100)), 5)
    await new Promise((r) => setTimeout(r, 300))
    let frames = 0, on = true; const f = () => { frames++; if (on) requestAnimationFrame(f) }; requestAnimationFrame(f); const { draws } = t.debug.stats
    await new Promise((r) => setTimeout(r, 700)); on = false; return { frames, draws: t.debug.stats.draws - draws }`)
  ok('while output rushes by, every picture is drawn once', busy.draws > 5 && busy.draws <= busy.frames + 2, busy)
  let opened = 0
  for (let i = 0; i < 8; i++) { await q.run('document.activeElement.blur()'); await q.tap([150, 200]); await sleep(40); opened += await q.run(`return document.activeElement.matches('.bt-typing')`) }
  ok('and every tap opens the keyboard', opened === 8, opened)
  ok('and it is read aloud meanwhile', await q.soon(`document.querySelector('.bt-said').textContent.includes('some words')`))
  if (draw === 'rows') {
    const made = `document.querySelectorAll('.bt-rows .bt-row').length`, seen = await q.run('return t.size.rows + 2'), during = await q.run(`return ${made}`)
    await q.run('clearInterval(flow)')
    ok('rows out of view are only made when the text rests, and ready for a finger then', during <= seen && await q.soon(`${made} > ${seen} * 1.4`), { seen, during, after: await q.run(`return ${made}`) })
  }
  await q.run('clearInterval(flow); t.close()')
}
