// The demo's programs that take the whole screen, tapped on a phone.
export default async ({ open, ok }) => {
  const p = await open('/', { width: 390, height: 760, scale: 2, touch: true }), { run, does, tap, find, button, soon } = p
  const shot = (n) => p.shot(new URL(`./out/${n}.png`, import.meta.url).pathname), back = () => soon(`shell.state === 'line'`)
  await shot('hello')
  await does('theme')
  await tap(await find('Tokyo Night'))
  ok('a tap tries a theme on', await soon(`term.theme.name.startsWith('Tokyo Night')`), await run('return term.theme.name'))
  await shot('theme')
  await button('back to before')
  ok('and it can be left as it was', await back() && await run('return term.theme.name') === 'Blood')
  await does('theme gruvbox light'); ok('a theme by name dresses the page too', await run(`return term.theme.name === 'Gruvbox Light' && document.documentElement.classList.contains('light')`))
  await does('theme blood')

  await does('mines')
  await tap(await run(`const r = document.querySelector('.bt-pane').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 300]`))
  ok('a tap digs', (await p.text()).match(/[1-8]/g)?.length > 3, await p.text())
  await button('mark'); ok('and marks, if asked', await p.shows('taps mark')); await button('dig')
  await run(`for (let i = 0; i < 400 && !/bled|spilled/.test(term.debug.rowText(0)); i++) { term.key(['ArrowLeft', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp'][i % 5]); term.type(' '); await term.debug.drawNow() }`)
  ok('the field ends one way or the other', /bled|spilled/.test(await p.text()), await p.text())
  await shot('mines')
  await button('quit'); ok('and gives the screen back', await back() && !/bled|spilled/.test(await p.text()), await p.text())

  await does('rain')
  ok('it rains', await soon(`Array.from({ length: 30 }, (_, i) => term.debug.rowText(i)).join('').replace(/\\s/g, '').length > 60`))
  await tap([195, 300]); await shot('rain')
  await button('quit'); await back()
  ok('and nothing runs on after it', await run(`await new Promise((r) => setTimeout(r, 100)); const n = term.debug.stats.draws; await new Promise((r) => setTimeout(r, 300)); return term.debug.stats.draws - n`) < 3)
  await does('rm -rf /'); await button('quit')
  ok("one can't break it", await p.shows('too deep') && (await does('ls')).includes('poem.txt'))
  await does('top'); ok('a busy screen', await p.shows('busy')); await button('quit'); await back()
}
