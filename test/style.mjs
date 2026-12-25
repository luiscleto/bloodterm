// How it looks and moves: themes, the cursor's trail, search bar, marks, bell and progress.
// node test/style.mjs URL gpu|rows
import { browse, sleep } from './browser.mjs'
import { fromGhostty, themeOf } from '../web/theme.js'
import { THEMES } from '../web/themes.js'
const [, , base, draw = 'gpu'] = process.argv
let bad = 0
const ok = (what, yes, more = '') => { console.log(`${yes ? 'ok ' : 'BAD'} ${draw} ${what}${yes ? '' : `  ${JSON.stringify(more)}`}`); if (!yes) bad++ }
const g = fromGhostty('# mine\nbackground = 101010\nforeground=#eeeeee\npalette = 1=#ff0000\npalette = 20=#123456\nfont-size = 12\n')
ok('a Ghostty theme can be read', g.base === 0x101010 && g.ink === 0xeeeeee && g.ansi[1] === 0xff0000 && g.ansi.length === 16 && g.isDark)
ok('every theme is complete', Object.values(THEMES).map((t) => themeOf(t)).every((t) => t.ansi.length === 16 && ['ink', 'base', 'cursor', 'cursorText', 'pick', 'match', 'link', 'accent'].every((k) => t[k] >= 0 && t[k] <= 0xffffff)))
const b = await browse(`${base}?draw=${draw}`, { width: 900, height: 640, gpu: true }), { run, until, key } = b
const v = (n) => run(`return getComputedStyle(term.element).getPropertyValue('--bt-${n}')`)
try {
  await until('window.ready'); await run('term.focus()'); await sleep(200)
  ok('Blood is the default', await v('base') === '#0a0909' && await v('accent') === '#dc1f3a' && (await run('return term.element.style.backgroundImage')).includes('gradient'))
  ok('its own font is used', await run(`return document.fonts.check('14px "Open Mono"') && [...document.fonts].some((f) => f.family.includes('Open Mono') && f.status === 'loaded')`))
  for (const line of ['true', 'false']) { await run(`term.type('${line}'); term.key('Enter')`); await sleep(150) }
  ok('a failed command is marked, and one that went well quietly', await run(`return document.querySelectorAll('.bt-mark.failed:not([hidden])').length === 1 && document.querySelectorAll('.bt-mark:not([hidden])').length === 2`))
  await run(`term.write('\\x1b]11;#204060\\x07')`); await sleep(150)
  ok("a program's own background hides the backdrop", await run('return term.element.style.backgroundImage') === '' && await v('base') === '#204060')
  await run(`term.write('\\x1b]111\\x07')`); await sleep(150)
  ok('and it comes back', (await run('return term.element.style.backgroundImage')).includes('gradient'))

  // The trail
  const watch = (what) => run(`const seen = [], t0 = performance.now(), el = document.querySelector('.bt-trail'); term.write(${JSON.stringify(what)}); let last = 0; await new Promise((r) => { const f = () => { const on = !el.hidden; seen.push(on); if (on) last = performance.now() - t0; performance.now() - t0 < 700 ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) }); return { shown: seen.includes(true), gone: !seen.at(-1), last }`)
  const far = await watch('\x1b[3;60H')
  ok('a jump leaves a trail that ends soon', far.shown && far.gone && far.last < 500, far)
  const near = await watch('x')
  ok('typing leaves none', !near.shown, near)
  await b.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  ok('nor does anything for who wants calm', !(await watch('\x1b[20;5H')).shown)
  await b.cmd('Emulation.setEmulatedMedia', { features: [] })

  // Bell and progress
  await run(`term.write('\\x07\\x1b]9;4;1;40\\x07')`); await sleep(350)
  ok('the bell glows and progress shows', await run(`const p = document.querySelector('.bt-progress'); return document.querySelector('.bt-bell').classList.contains('rung') && !p.hidden && p.getAttribute('aria-valuenow') === '40' && getComputedStyle(p, '::before').width.startsWith('3')`))
  await run(`term.write('\\x1b]9;4;0\\x07')`); await sleep(100)
  ok('progress goes away at the end', await run(`return document.querySelector('.bt-progress').hidden`))

  // Search bar
  await run(`const e = document.getElementById('sample'); e.value = 'log'; e.onchange()`); await sleep(400); await run('term.focus()')
  await key('F', 'KeyF', 70, 10); await b.cmd('Input.insertText', { text: 'error' }); await sleep(200)
  const told = () => run(`return document.querySelector('.bt-find output').value`)
  const first = await told()
  await key('Enter', 'Enter', 13); await sleep(100)
  const [n, all] = first.split('/').map(Number)
  ok('Ctrl+Shift+F finds, Enter goes up', n === all && all > 100 && await told() === `${n - 1}/${all}`, [first, await told()])
  ok('matches are marked beside the scroll bar', await run(`const r = document.querySelector('.bt-ruler'), d = r.getContext('2d').getImageData(0, 0, r.width, r.height).data; return !r.hidden && d.some((x) => x)`))
  await key('Escape', 'Escape', 27); await sleep(150)
  ok('Escape closes it, clears the marks and gives the keyboard back', await run(`return document.querySelector('.bt-find').hidden && document.querySelector('.bt-ruler').hidden && !document.querySelector('.bt-match:not([hidden])') && document.activeElement.classList.contains('bt-typing')`))

  // Themes
  await run(`const { THEMES } = await import('/web/themes.js'); term.setTheme({ dark: THEMES.Blood, light: THEMES['Blood Light'] })`)
  await b.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }); await sleep(200)
  ok('it can follow the system to light', await run('return term.theme.name') === 'Blood Light' && await v('base') === '#fafbfd' && await run('return term.element.classList.contains("light")'))
  await b.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await sleep(200)
  ok('and back to dark', await run('return term.theme.name') === 'Blood')
  await run(`term.setTheme({ base: '#102030', ink: 0xffffff })`); await sleep(100)
  ok('an own theme needs only a few colours', await v('base') === '#102030' && await v('ink') === '#ffffff' && await run('return term.element.style.backgroundImage') === '')
  await run('term.setTheme(); term.write("\\x1b[1 q"); term.focus()'); await key('x', 'KeyX', 88); await sleep(200)
  ok('the cursor blinks', await run(`return document.querySelector('.bt-cursor').classList.contains('blinks')`))
  await sleep(12600)
  const n0 = await run('return term.debug.stats.draws'); await sleep(1500)
  ok('and rests when nobody types, as does everything else', !await run(`return document.querySelector('.bt-cursor').classList.contains('blinks')`) && await run('return term.debug.stats.draws') === n0)
  ok('nothing went wrong on the page', !b.logs.some((l) => /THROWN|error/i.test(l) && !/404/.test(l)), b.logs.slice(0, 4))
} catch (e) { ok(String(e).slice(0, 600), false, b.logs.slice(0, 4)) } finally { await b.close() }
console.log(bad ? `${bad} BAD` : `all right with ${draw}`)
process.exit(bad ? 1 : 0)
