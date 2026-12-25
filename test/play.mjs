// The pretended shell of the demo page, used on a phone: typing, the buttons under it, and programs.
// node test/play.mjs URL gpu|rows
import { browse, sleep } from './browser.mjs'
const [, , base = 'http://127.0.0.1:8790/', draw = 'gpu'] = process.argv
let bad = 0
const ok = (what, yes, more = '') => { console.log(`${yes ? 'ok ' : 'BAD'} ${draw} ${what}${yes ? '' : `  ${JSON.stringify(more)}`}`); if (!yes) bad++ }
const b = await browse(`${base}?draw=${draw}`, { width: 390, height: 760, scale: 2, touch: true }), { run, until, finger } = b
const text = () => run(`return Array.from({ length: term.size.rows + 1 }, (_, i) => term.debug.rowText(i).trimEnd()).join('\\n').trimEnd()`)
const type = async (t) => { await b.cmd('Input.insertText', { text: t }); await sleep(40) }
const enter = async (ms = 250) => { await b.key('Enter', 'Enter', 13); await sleep(ms) }
const press = async (name, vk, held = 0) => { await b.key(name, name, vk, held); await sleep(40) }
// What a command printed: from its line on.
const does = async (line, ms) => { await run(`term.write('')`); await type('clear'); await enter(); await type(line); await enter(ms); return (await text()).split('\n').slice(1, -1).map((l) => l.trimEnd()).join('\n') }
const last = async () => { await sleep(260); return (await text()).split('\n').at(-1) }
const line = async () => { await sleep(120); return run('return typed()') }
const chips = () => run(`return [...document.querySelectorAll('#chips button')].map((e) => e.textContent)`)
const tapAt = async (x, y) => { await finger('touchStart', x, y); await finger('touchEnd'); await sleep(120) }
const chip = async (label, ms = 300) => { const r = await run(`const e = [...document.querySelectorAll('#chips button')].find((e) => e.textContent === ${JSON.stringify(label)}); if (!e) return null; e.scrollIntoView({ inline: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`); if (!r) return ok(`button ${label}`, false, await chips()); await tapAt(...r); await sleep(ms) }
const shot = (n) => b.shot(new URL(`./out/play-${n}-${draw}.png`, import.meta.url).pathname)
try {
  await until('window.ready'); await sleep(400)
  ok('it greets', (await text()).includes('bloodterm') && (await last()) === '›', await text())
  ok('buttons offer something to do', (await chips())[0] === 'help', await chips())
  await shot('hello')
  await chip('help')
  ok('a button runs a command, without the keyboard', (await text()).includes('minefield') && !await run(`return document.activeElement.matches('.bt-typing')`), await text())
  ok('nothing is wider than the screen', await run('return document.documentElement.scrollWidth <= innerWidth'))
  await shot('help')
  await run('term.focus()')

  // Commands
  ok('files', (await does('ls')).includes('poem.txt') && !(await text()).includes('.vault'), await text())
  ok('hidden ones too', (await does('ls -a')).includes('.vault'), await text())
  ok('pipes', await does('cat notes/words.txt | grep a | head | wc') === '7 lines, 7 words', await text())
  ok('writing and adding to a file', await does('echo "a  b" > x; echo c >> x && cat x') === 'a  b\nc', await text())
  ok('folders', (await does('mkdir -p; cd notes; pwd; cd ..; ls notes')).includes('/home/you/notes'), await text())
  ok('a mistake is told, and stops what depends on it', await does('cat nothing && echo no') === 'cat: nothing: no such file', await text())
  for (const word of ['constructor', '__proto__', 'toString x']) ok(`${word} is no command`, (await does(word)).includes('not found'), await text())
  ok('control characters in a name stay harmless', (await does("cat '\\u202e'")).includes('no such file'), await text())
  ok('the last mistake leaves the shell alive', await does('echo "open') === 'a quote is still open' && await does('echo ok') === 'ok', await text())

  // The line
  await type('clear'); await enter()
  await type('ca'); await press('Tab', 9); ok('Tab completes a command', await line() === 'cat ', await line())
  await type('no'); await press('Tab', 9); ok('and a folder', await line() === 'cat notes/', await line())
  await type('w'); await press('Tab', 9); ok('and a file', await line() === 'cat notes/words.txt ', await line())
  await press('Home', 36); await type('é日👩‍💻'); ok('typing in the middle', await line() === 'é日👩‍💻cat notes/words.txt ', await line())
  await press('Backspace', 8); await press('Backspace', 8); await press('Backspace', 8); await press('End', 35)
  ok('Backspace takes whole characters', await line() === 'cat notes/words.txt ', await line())
  await press('w', 87, 2); ok('Ctrl+W takes a word', await line() === 'cat ', await line())
  await press('u', 85, 2); ok('Ctrl+U takes all', await line() === '', await line())
  await type('echo first'); await enter(); await type('ls'); await enter()
  await type('ec'); await press('ArrowUp', 38); ok('the arrows find what began the same', await line() === 'echo first', await line())
  await press('ArrowDown', 40); ok('and come back', await line() === 'ec', await line())
  await press('c', 67, 2); ok('Ctrl+C gives a new line', await line() === '', await line())
  const long = 'echo ' + 'abcdefghi '.repeat(9)
  await type(long); await press('Home', 36); await type('#'); await sleep(250)
  ok('a line longer than the screen wraps, and can be changed at its start', (await text()).replace(/\n/g, '').endsWith(`› #${long}`.trimEnd()), await text())
  await press('c', 67, 2)
  await run(`term.paste('echo a\\necho b\\n')`); await sleep(300)
  ok('pasted lines run one by one', /› echo a\na\n› echo b\nb\n›$/.test(await text()), await text())
  await type('cat n'); ok('buttons complete too', (await chips()).includes('notes/'), await chips())
  await chip('notes/'); await chip('notes/todo.txt'); await chip('run cat notes/todo.…'); ok('up to running it', (await text()).includes('bleed again'), await text())

  // Programs
  await type('theme'); await enter()
  const h = await run(`return parseFloat(getComputedStyle(term.element).getPropertyValue('--bt-h'))`), pane = await run(`const r = document.querySelector('.bt-pane').getBoundingClientRect(); return { x: r.x, y: r.y, h: r.height, w: r.width }`)
  ok("the phone's keyboard stays away from tapped programs", await run(`return document.querySelector('.bt-typing').inputMode`) === 'none')
  await tapAt(120, pane.y + 6 + h * 5.5); await sleep(200)
  ok('a tap tries a theme on', await run('return term.theme.name') === 'Tokyo Night' || await run('return term.theme.name') === 'Catppuccin Latte', await run('return term.theme.name'))
  await shot('theme')
  await chip('back to before'); ok('and it can be left as it was', await run('return term.theme.name') === 'Blood' && await run(`return document.querySelector('.bt-typing').inputMode`) === '', await run('return term.theme.name'))
  await type('theme blood li'); await press('Tab', 9); await enter(); ok('a theme by name', await run('return term.theme.name') === 'Blood Light', await text())
  await type('theme blood'); await enter()
  await type('mines'); await enter()
  await tapAt(195, pane.y + pane.h / 2); await sleep(300)
  ok('a tap digs', (await text()).match(/[1-8]/g)?.length > 3, await text())
  await shot('mines')
  for (let i = 0; i < 60 && !/bled|spilled/.test(await text()); i++) { await run(`term.key(['ArrowLeft', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp'][${i} % 5]); term.type(' ')`); await sleep(30) }
  ok('the field ends one way or the other', /bled|spilled/.test(await text()), await text())
  await sleep(700); await shot('lost')
  await chip('quit'); ok('and gives the screen back', (await last()) === '›' && !(await text()).includes('bled'), await text())
  await type('rain'); await enter(1500)
  await tapAt(195, pane.y + 200); await sleep(400); await shot('rain'); await chip('quit')
  ok('rain ends', (await last()) === '›', await text())
  ok('and nothing runs on after it', await run(`const n = term.debug.stats.draws; await new Promise((r) => setTimeout(r, 500)); return term.debug.stats.draws - n`) < 4)
  await type('less poem.txt'); await enter(); ok('a file by pages', (await text()).includes('line 1 of'), await text()); await type('q'); await sleep(250)
  ok('and out', await last() === '›', await text())
  await type('build'); await enter(4200); ok('a build fails with a link', (await text()).includes('src/main.blood:12:3') && await run(`return document.querySelectorAll('.bt-mark.failed:not([hidden])').length > 0 && document.querySelector('.bt-progress').hidden`), await text())
  await type('bench'); await enter(6000); ok('it measures itself', /MB a second/.test(await text()), await text())
  await type('nvim'); await enter(1500); await type('q'); await sleep(400); ok('Neovim, and back at the right size', (await text()).includes('recording') && await run('return term.size.cols === term.fits.cols'), await text())
  await type('rm -rf /'); await enter(600); await chip('quit'); ok('one can\'t break it', (await text()).includes('too deep') && (await does('ls')).includes('poem.txt'), await text())
  const pics = await does('pictures', 500); ok('pictures', pics.includes('Sixel'), pics); await shot('pictures')
  await b.cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 420, deviceScaleFactor: 2, mobile: true }); await sleep(400); await shot('keyboard')
  ok('with the keyboard open, the line is in view', (await last()) === '›', await text())
} catch (e) { ok('the test itself', false, e.stack) }
ok('no errors', b.logs.length === 0, b.logs.slice(0, 5))
await b.close(); console.log(bad ? `${bad} BAD` : `all right with ${draw}`); process.exit(bad ? 1 : 0)
