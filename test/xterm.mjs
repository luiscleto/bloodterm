// bloodterm/xterm.js: the same host once with xterm.js and once with it, and what they get compared.
// Then the add-ons, what is refused, and opening late. xterm-host.ts is the host.
import { execFile } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { CTRL, sleep } from './browser.mjs'
const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const PACKAGES = ['@xterm/xterm', '@xterm/addon-fit'], SETTLED = 'await new Promise((r) => setTimeout(r, 120));'

// What both do. Each is code for the page, or keys pressed first.
const STEPS = {
  'open and fit return at once, and the size is told': `window.t = start('a', { fontFamily: 'monospace', fontSize: 14 }); t.fitAddon.fit(); const s = told('resize'); return [s.length, s[0][0] === t.cols, s[0][1] === t.rows, t.cols > 20, t.element.parentElement.id]`,
  'what is written before it is there is processed in order, and never at once': `const log = []; t.write('one', () => log.push(1)); log.push('after'); t.writeln('', () => log.push(2)); await written(t, 'two'); return [log, text(t).slice(0, 3)]`,
  'a host that counts its writes gets to zero': `let left = 0; await new Promise((done) => { for (let i = 0; i < 100; i++) { t.write('x'.repeat(5000), () => { left = Math.max(left - 1, 0); if (i === 99) done() }); left++ } }); await written(t, '\\x1b[2J\\x1b[H'); return left`,
  'keys come with their event, and then as data': [`told()`, ['a', 'Enter', 'ArrowUp', 'Backspace', 'Tab', ['c', CTRL]], `return told('key', 'data')`],
  'a handler that returns nothing keeps no key': [`t.attachCustomKeyEventHandler(() => {})`, ['a', 'Enter'], `return told('data')`],
  'one that returns false does': [`window.asked = []; t.attachCustomKeyEventHandler((e) => { if (e.type !== 'keypress') asked.push(e.type + e.key); return !['b', 'Backspace', 'Enter'].includes(e.key) })`, ['a', 'b', 'Backspace', 'Enter', 'ArrowUp'], `t.attachCustomKeyEventHandler(() => true); return [told('data'), asked]`],
  'sizes that are none are refused, small ones raised': `const all = []; for (const s of [[20, 5], [20, 5], [NaN, 3], [2.5, 3], [1, 0], [20, 5]]) try { t.resize(...s); all.push([t.cols, t.rows]) } catch { all.push('threw') } return [all, told('resize')]`,
  'rows are read with wide characters, joined ones and wraps': `t.reset(); await written(t, 'ab \\u65e5\\u672ce\\u0301 x \\r\\n' + '0123456789'.repeat(3) + '\\r\\n$ '); const b = t.buffer.active, l = b.getLine(0)
    return [text(t), b.type, b.length, b.baseY, b.viewportY, b.cursorX, b.cursorY, l.length, l.translateToString(), l.translateToString(true, 3, 7), b.getLine(99) === undefined, [0, 3, 4, 7, 8, 19].map((x) => [l.getCell(x).getChars(), l.getCell(x).getWidth(), l.getCell(x).getCode()]), l.getCell(20) === undefined]`,
  'it scrolls to where it is told, and says so': `for (let i = 0; i < 20; i++) t.writeln('row ' + i); await written(t, '$ '); ${SETTLED} told(); const all = []
    for (const [how, n] of [['scrollToTop'], ['scrollLines', 3], ['scrollToLine', 7], ['scrollPages', 1], ['scrollPages', -1], ['scrollToBottom'], ['scrollToLine', 4]]) { t[how](n); ${SETTLED} all.push([t.buffer.active.viewportY, told('scroll').at(-1)]) }
    await written(t, 'more\\r\\n'); all.push(t.buffer.active.viewportY, t.buffer.active.baseY); t.scrollToBottom(); return all`,
  'text is selected by its place': `t.select(2, 5, 3); const all = [], look = () => all.push(t.hasSelection(), t.getSelection(), t.getSelectionPosition() ?? null); look(); t.select(18, 1, 5); look(); t.selectLines(6, 7); look(); ${SETTLED} t.clearSelection(); look(); ${SETTLED} return [all, told('selection').slice(-2)]`,
  'clearing leaves the prompt': `await written(t, '$ ls'); t.clear(); const b = t.buffer.active; return [text(t), b.length, b.baseY, b.cursorX, b.cursorY]`,
  'title and bell are told, and an add-on hears them': `await written(t, '\\x1b]2;name\\x07\\x07'); return told('title', 'rang')`,
  'answers are data, and no key': `await written(t, '\\x1b[5n'); return told('data', 'key')`,
  'pastes are one line end each, and told apart if asked': `t.paste('a\\nb\\r\\nc'); await written(t, '\\x1b[?2004h'); t.paste('x'); await written(t, '\\x1b[?2004l'); t.input('ls\\r'); t.input('quiet', false); return told('data', 'key')`,
  'without stdin only keys are heard': [`t.options.disableStdin = true; t.input('x'); t.input('x', false); t.paste('y'); await written(t, '\\x1b[5n')`, ['q', 'Enter'], `t.options.disableStdin = false; return told('data', 'key')`],
  'line ends are completed if asked': `t.reset(); t.options.convertEol = true; t.write(new TextEncoder().encode('a\\nb\\n')); await written(t, 'c\\nd'); t.options.convertEol = false; return text(t)`,
  'options are set one by one or together': `let threw = 0; try { t.options.cols = 5 } catch { threw++ } t.options = { fontSize: 20, theme: { background: '#102030' } }; const { fontSize, theme, scrollback, fontFamily } = t.options; t.options.fontSize = 14; return [threw, fontSize, theme, typeof scrollback, fontFamily, t.options.nothing === undefined]`,
  'a full-screen program has a buffer of its own': `const b = t.buffer, all = []; await written(t, '\\x1b[?1049h\\x1b[Hfull'); all.push(b.active.type, b.active === b.alternate, b.active.length, b.active.getLine(0).translateToString(true)); await written(t, '\\x1b[?1049l'); all.push(b.active.type, b.active === b.normal); return all`,
  'many writes are told once': `${SETTLED} told(); for (let i = 0; i < 50; i++) t.write('.'); await written(t, ''); ${SETTLED} return told('parsed').length`,
  'mouse reports that are no text are binary': [`t.resize(300, 10); await written(t, '\\x1b[?1000h'); ${SETTLED} told()`, { click: [780, 30] }, `t.resize(20, 5); return told('data', 'binary').map(([kind, s]) => [kind, s.length])`],
  'without a height it takes that of its rows': `const el = document.getElementById('free'), f = start('free', { rows: 10, cols: 40 }); await written(f, ''); const ten = el.clientHeight; f.resize(40, 20); const all = [ten > 100, el.clientHeight === 2 * ten, f.fitAddon.proposeDimensions().rows]; f.dispose(); return [...all, el.childElementCount, f.counter.ended]`,
  'it can be written to before it is in the page': `const f = new Terminal({ rows: 5, cols: 30 }); await written(f, 'early'); const all = [f.element === undefined, f.buffer.active.getLine(0).translateToString(true)]; f.dispose(); return all`,
  'the end is quiet': `told(); for (const l of listening) l.dispose(); t.resize(30, 9); t.dispose(); t.dispose(); t.write('x'); return [told('resize'), t.counter.ended, document.getElementById('a').childElementCount]`,
}
const walk = async (p) => {
  const all = {}
  for (const [what, step] of Object.entries(STEPS)) {
    for (const part of Array.isArray(step) ? step : [step]) {
      if (typeof part === 'string') all[what] = await p.run(part).catch((e) => `threw ${e.message}`)
      else if (part.click) await p.click(part.click)
      else { await p.run('told(); t.focus()'); for (const k of part) await p.key(...[k].flat()) }
    }
  }
  return all
}

export default async ({ open, ok }) => {
  // Its types are xterm.js's, as far as the host goes.
  mkdirSync(here('out'), { recursive: true })
  await Promise.all([['theirs', {}], ['ours', Object.fromEntries(PACKAGES.map((k) => [k, ['../../web/xterm.d.ts']]))]].map(async ([name, paths]) => {
    writeFileSync(here(`out/${name}.json`), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'esnext', module: 'esnext', moduleResolution: 'bundler', types: [], paths }, files: ['../xterm-host.ts'] }))
    const wrong = await new Promise((r) => execFile(here('../node_modules/.bin/tsc'), ['-p', here(`out/${name}.json`)], (e, said) => r(e && said + e)))
    ok(`the host compiles with ${name === 'ours' ? 'our types' : 'those of xterm.js'}`, !wrong, wrong)
  }))
  const host = { entryPoints: [here('xterm-host.ts')], bundle: true, format: 'esm', target: 'esnext', logLevel: 'error' }, ours = '/web/xterm.js'
  await Promise.all([
    build({ ...host, outfile: here('out/theirs.js') }), build({ ...host, outfile: here('out/ours.js'), alias: Object.fromEntries(PACKAGES.map((k) => [k, ours])), external: [ours] }),
    build({ entryPoints: [here('../node_modules/@xterm/xterm/css/xterm.css')], outfile: here('out/theirs.css'), logLevel: 'error' }),
  ])
  const size = { width: 800, height: 600 }
  const b = await open('/test/xterm.html', size), chromium = !b.lacks.length
  if (chromium) {
    const a = await open('/test/page.html', size)
    // xterm.js writes style sheets of its own, which the test server forbids.
    await a.cmd('Page.setBypassCSP', { enabled: true })
    await a.cmd('Page.navigate', { url: await a.run(`return new URL('xterm.html?theirs', location.href).href`) }); await a.until('window.Terminal')
    const [want, got] = await Promise.all([walk(a), walk(b)])
    for (const what of Object.keys(STEPS)) ok(what, JSON.stringify(got[what]) === JSON.stringify(want[what]) && !/^"threw/.test(JSON.stringify(got[what])), `\n  xterm.js ${JSON.stringify(want[what])}\n  ours     ${JSON.stringify(got[what])}`)
  } else {
    // It can't be made to run xterm.js, so what matters most is compared with what Chromium's gave.
    const got = await walk(b), keys = Object.keys(STEPS).find((k) => k.startsWith('keys come')), threw = Object.entries(got).filter(([, v]) => /^threw/.test(v))
    ok('the host runs', !threw.length, threw)
    ok(keys, JSON.stringify(got[keys]) === JSON.stringify([['a', 'a'], ['\r', 'Enter'], ['\x1b[A', 'ArrowUp'], ['\x7f', 'Backspace'], ['\t', 'Tab'], ['\x03', 'c']].flatMap((k) => [['key', k], ['data', k[0]]])), got[keys])
  }

  const p = await open('/test/xterm.html', size), { run } = p
  p.expects = /none\.wasm|404|compileStreaming/
  const is = async (what, code, want) => { const got = await run(code).catch((e) => e.message); ok(what, JSON.stringify(got) === JSON.stringify(want), got) }
  await run(`window.why = (f) => { try { f(); return 'nothing' } catch (e) { return e.message } }; window.settled = () => new Promise((r) => setTimeout(r, 120))`)
  await run(`window.t = start('a', { theme: { background: 'rgb(16 32 48)', selectionBackground: '#ff000080', brightRed: 'red' }, minimumContrastRatio: 4.5, scrollback: 50, fontWeight: 'bold' }); t.focus(); t.reset(); await null; await null; t.options.cursorStyle = 'bar'; t.write('in order'); window.n = await t.ready`)
  await is('options reach the terminal, also those set while it opens', `const h = n.theme; return [h.base, h.pick, Math.round(h.pickStrength * 10), h.ansi[9], h.ansi[1] === n.theme.ansi[1], h.isDark, n.debug.state().cursorShape, text(t)[0], getComputedStyle(n.element).fontWeight, document.activeElement === t.textarea]`, [0x102030, 0xff0000, 5, 0xff0000, true, true, 2, 'in order', '700', true])
  await is('colours of all kinds are read', `const { fromXterm } = await import('/web/theme.js'); return ['rgba(255, 128, 0, 0.5)', 'rgb(100 50 25 / 0.02)', '#abc', 'oklch(1 0 0)', 'none such'].map((c) => { const t = fromXterm({ selectionBackground: c }); return t ? [t.pick.toString(16), t.pickStrength] : null })`, [['ff8000', 0.5], ['643219', 0.02], ['aabbcc', 1], ['ffffff', 1], null])
  await is('a light theme is one, and an empty one is the default', `t.options.theme = { background: 'white' }; const light = !n.theme.isDark; t.options.theme = {}; return [light, n.theme.name]`, [true, 'Blood'])
  await is('programs get no clipboard they had not before', `let wrote = 0; navigator.clipboard.writeText = async () => { wrote++ }; await written(t, '\\x1b]52;c;aGk=\\x07'); return wrote`, 0)
  await is('what isn’t covered says its name', `return [() => t.parser.registerOscHandler(9, () => true), () => t.onRender(() => {}), () => t._core, () => t.buffer.alternate.length, () => t.buffer.active.getLine(0).getCell(0).isBold(), () => { t.unicode.activeVersion = '6' }].map((f) => why(f).replace("bloodterm/xterm.js doesn't cover ", ''))`,
    ['terminal.parser', 'terminal.onRender', 'add-ons and pages that reach into the inside of xterm.js (terminal._core)', 'reading buffer.alternate while the other one is shown', "a cell's isBold()", 'unicode.activeVersion 6'])
  await run(`window.warnings = []; const warn = console.warn; console.warn = (s) => { warnings.push(s.replace("bloodterm/xterm.js doesn't cover ", '')) }; window.unwarn = () => { console.warn = warn }`)
  await is('the defaults of what isn’t covered are fine', `t.options = { macOptionIsMeta: false, windowOptions: { getWinTitle: false }, windowsPty: {}, tabStopWidth: 8 }; t.unicode.activeVersion = '11'; t.refresh(0, 1); return [t.options.tabStopWidth, warnings]`, [8, []])
  await is('an option that isn’t covered warns once, and the rest is set', `for (let i = 0; i < 2; i++) t.options = { nonsense: 1, macOptionIsMeta: true, scrollback: 5, theme: { extendedAnsi: ['red'] }, linkHandler: { activate() {}, allowNonHttpProtocols: true }, lineHeight: 1.5 }
    const f = new x.Terminal({ bellSound: '', rows: 5 }), o = t.options; new x.WebLinksAddon(undefined, { urlRegex: /a/ }); await written(f, 'fine'); const all = [warnings, o.nonsense === undefined, o.macOptionIsMeta, o.scrollback, o.lineHeight, f.buffer.active.getLine(0).translateToString(true)]
    f.dispose(); t.options = { theme: {}, linkHandler: null, lineHeight: 1 }; unwarn(); return all`,
    [['the option nonsense', 'the option macOptionIsMeta: true', 'changing the option scrollback once the terminal is there', 'theme.extendedAnsi', 'linkHandler.allowNonHttpProtocols', 'the option bellSound', "WebLinksAddon's urlRegex"], true, false, 50, 1.5, 'fine'])

  // Add-ons
  await is('search counts and moves', `const s = new x.SearchAddon(), all = []; s.onDidChangeResults((r) => all.push([r.resultIndex, r.resultCount])); t.loadAddon(s); await written(t, '\\x1bcab AB ab'); const early = s.findNext('b$', { regex: true }); while (all.at(-1)?.[1] !== 1) await new Promise((r) => setTimeout(r, 5)); s.clearDecorations(); all.splice(0, Infinity, early); all.push(s.findPrevious('ab'), s.findPrevious('ab'), s.findNext('ab'), s.findNext('ab', { caseSensitive: true }), s.findNext('b$', { regex: true }), s.findNext('zz')); s.clearDecorations(); return all`,
    [true, [2, 3], [1, 3], [2, 3], [1, 2], [0, 1], [-1, 0], true, true, true, true, true, false, [-1, 0]])
  await is('what is serialized draws the same, a full-screen program included', `const s = new x.SerializeAddon(); t.loadAddon(s); await written(t, '\\x1bc\\x1b[31mred\\x1b[0m\\r\\nshell\\x1b[?1049h\\x1b[Hfull'); const saved = s.serialize(), f = new x.Terminal({ cols: t.cols, rows: t.rows }); await written(f, saved); const all = [f.buffer.active.getLine(0).translateToString(true)]; await written(f, '\\x1b[?1049l'); all.push(f.buffer.active.getLine(1).translateToString(true)); f.dispose(); await written(t, '\\x1b[?1049l'); all.push(/<\\w+/.test(s.serializeAsHTML()), why(() => s.serialize({ excludeModes: true }))); return all`, ['full', 'shell', true, "bloodterm/xterm.js doesn't cover serialize() with excludeModes"])
  await run(`window.went = []; t.loadAddon(new x.WebLinksAddon((e, uri) => went.push(['open', e.type, uri]), { hover: (e, uri) => went.push(['hover', e.type, uri]), leave: (e, uri) => went.push(['leave', e.type, uri]) })); await written(t, '\\x1bchttps://a.example/x'); await settled()`)
  const at = await run(`const r = t.element.getBoundingClientRect(); return [r.x + 40, r.y + 8]`)
  await p.hover(at); await p.click(at); await p.hover([at[0], at[1] + 60])
  await is('the host decides what links do', 'await settled(); return went', [['hover', 'mousemove', 'https://a.example/x'], ['leave', 'mousemove', 'https://a.example/x'], ['open', 'mouseup', 'https://a.example/x']])
  await is('a socket is attached both ways, until it closes', `const s = Object.assign(new EventTarget(), { readyState: 1, sent: [], send(d) { this.sent.push(d) } }); t.loadAddon(new x.AttachAddon(s)); t.reset(); const say = (data) => s.dispatchEvent(new MessageEvent('message', { data })); say('te'); say(new TextEncoder().encode('xt').buffer); t.input('in'); await written(t, ''); s.dispatchEvent(new Event('close')); say('!'); t.input('late'); await written(t, ''); return [s.binaryType, text(t)[0], s.sent]`, ['arraybuffer', 'text', ['in']])

  if (chromium) {
    const control = (type) => p.cmd('Input.dispatchKeyEvent', { type, key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 })
    await run(`await written(t, '\\x1b[?1003h\\x1b[?1006h'); t.focus(); told()`); await control('rawKeyDown'); await p.hover(at); await p.hover([at[0] + 90, at[1]]); await control('keyUp')
    await is('what the mouse says while a key is held is no key', `await written(t, '\\x1b[?1003l\\x1b[?1006l'); return [...new Set(told('key', 'data').map(([kind]) => kind))]`, ['data'])
  }

  // Size, and fingers that change it
  await is('a larger font leaves fewer columns once it is fitted, and a size set by hand stays', `t.fitAddon.fit(); const { cols } = t, all = []; told(); t.options.fontSize = 28; await settled(); all.push(t.cols < cols * 0.6, told('resize').length); t.resize(33, 7); t.options.fontSize = 14; await settled(); return [...all, t.cols, t.rows]`, [true, 1, 33, 7])
  if (chromium) {
    const f = await open('/test/xterm.html', { width: 400, height: 600, touch: true })
    await f.run(`window.t = start('a'); t.fitAddon.fit(); window.term = await t.ready; await written(t, 'text'); told()`)
    const cols = await f.run('return t.cols')
    await f.pinch([200, 140], 80, 160)
    ok('two fingers make the text larger, and the host hears the new size', await f.soon(`t.cols < ${cols} && t.options.fontSize > 14 && told('resize').length`), await f.run('return [t.cols, t.options.fontSize]'))
    await f.run('t.options.disableStdin = true'); await sleep(400); await f.tap([200, 100])
    ok('without stdin a tap opens no keyboard', await f.run(`return t.textarea.inputMode`) === 'none')
  }

  // Opening
  await is('disposed of at once or while it opens, nothing stays open', `const all = []; for (const wait of [0, 9]) { const f = new x.Terminal(); f.open(document.getElementById('free')); const el = f.element; for (let i = 0; i < wait; i++) await null; f.dispose(); await settled(); await settled(); all.push(el.isConnected, el.childElementCount) } return all`, [false, 0, false, 0])
  await is('a module that is missing is reported', `const f = new x.Terminal({ wasm: '/web/none.wasm' }); try { await f.ready; return 'fine' } catch { return 'told' } finally { f.dispose() }`, 'told')
}
