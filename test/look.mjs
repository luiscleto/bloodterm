// Blinking text, and signs that the font joins. In the font of test/joins.py `=>` and `=<` are filled
// boxes over both cells when they are joined; otherwise each sign is only a line at the bottom.
import { sleep } from './browser.mjs'
export default async ({ open, ok, draw }) => {
  const p = await open('/test/page.html', { width: 800, height: 600 }), { run, cell } = p
  await run(`const f = new FontFace('Joins', 'url(/test/joins.woff2)'); document.fonts.add(await f.load())
    window.term = await open_('a', { painter: '${draw}', fontFamily: 'Joins, "Open Mono"', cursorTrail: false, theme: { ink: '#ffffff', base: '#000000', pick: '#0000ff', pickStrength: 0.1 } }); term.focus()`)
  const bright = async (row, col) => { const [r, g] = await p.colour(await cell(row, col)); return r > 200 && g > 200 }
  // Which cells of the first row are filled in their middle.
  const filled = async (n) => { let s = ''; for (let i = 0; i < n; i++) s += await bright(0, i) ? '#' : '.'; return s }
  const is = async (what, want) => { const got = await filled(want.length); ok(what, got === want, got) }

  await run(`term.write('=>0=<0=\\x1b[1m>\\x1b[0m\\r\\n')`)
  await is('signs are not joined, even if the font does', '..#..#..')
  await run('term.setOptions({ ligatures: true })')
  await is('they are if asked for, but not where the look changes', '######..')
  // The font's 0 leaves a sixth of its cell free. In page text a joined sign may stick out by part of a dot, as others do.
  ok('and what follows stays in its column', !await bright(0, 1.65) && !await bright(0, 4.65) && await bright(0, 1.4) && await bright(0, 4.4))
  await run(`term.write('\\x1b[1;1H')`); ok('under the cursor they are apart', await filled(6).then((s) => s.slice(1) === '.####'))
  await run(`term.write('\\x1b[1;4H')`); ok('and joined again when it has left', await filled(6).then((s) => s.slice(0, 3) + s.slice(4) === '###.#'))
  await run(`term.write('\\x1b[3;1H')`); await p.drag([await cell(0, 1), await cell(0, 2)])
  ok('one that is selected in part keeps its shape', await run('return term.selection()') === '>0' && await bright(0, 0) && await bright(0, 3), await run('return term.selection()'))
  await run(`term.clearSelection(); term.setOptions({ fontFamily: '"Open Mono"' })`); await is('another font has others', '..')
  await run(`term.setOptions({ fontFamily: 'Joins, "Open Mono"' })`); await is('and the first its own', '######..')
  await run('term.setOptions({ letterSpacing: 3 })'); await is('spaced out they stay apart', '..#..#..')
  await run('term.setOptions({ letterSpacing: 0, ligatures: false })'); await is('as when it is turned off', '..#..#..')
  // Here a cell is as wide as the font has it, so nothing but the style keeps them apart.
  await run('term.setOptions({ fontSize: 10 })'); await is('at any size', '..#..#..'); await run('term.setOptions({ fontSize: 14 })')

  // A theme can have a solid colour for the selection. The first sign is a filled box: ink, not selection.
  await run(`term.setOptions({ ligatures: true, theme: { ink: '#303030', base: '#fafafa', pick: '#e0e0e0', pickStrength: 1 } }); term.write('\\x1b[2J\\x1b[H=>  a\\x1b[7m   ')`); await p.drawn()
  await run('term.selectAll()'); await p.drawn()
  const ink = await p.colour(await cell(0, 0)), ground = await p.colour(await cell(0, 2))
  const turned = await p.colour(await cell(0, 6))
  ok('a selection is seen on cells of other colours', turned.slice(0, 3).every((c) => c > 0x30 + 40), turned)
  ok('selected text shows through a solid selection', ink.slice(0, 3).every((c) => c < 130) && ground.slice(0, 3).every((c) => Math.abs(c - 0xe0) < 3), [ink, ground])
  await run(`term.clearSelection(); term.setOptions({ ligatures: false, theme: { ink: '#ffffff', base: '#000000', pick: '#0000ff', pickStrength: 0.1 } }); term.write('\\x1b[m\\x1b[2J\\x1b[H')`)

  // Blinking. A 0 on red, which stays while the 0 goes.
  await run(`term.write('\\x1bc\\x1b[5;41m0\\x1b[0m0\\x1b[2;1H'); document.activeElement.blur(); term.focus()`)
  const seen = async (ms) => { const all = new Set(), t0 = Date.now(); while (Date.now() - t0 < ms) { const [r, g] = await p.colour(await cell(0, 0)); all.add(g > 200 ? 'text' : r > 100 ? 'ground' : 'nothing'); if (all.size > 1) break } return [...all].sort().join() }
  const both = 'ground,text', once = 1300
  let s = await seen(once); ok('text that blinks goes and comes, its background stays', s === both, s)
  ok('text beside it stays', await bright(0, 1))
  await run('term.selectAll()'); s = await seen(once); ok('selected, it can be read', s === 'text', s); await run('term.clearSelection()')
  await run(`term.find('0')`); s = await seen(once); ok('as when something is found', !s.includes('nothing') && !s.includes(both), s); await run('term.clearFind()')
  await run('term.setOptions({ blinkText: false })'); s = await seen(once); ok('it stays if the host wants it so', s === 'text', s)
  await run('term.setOptions({ blinkText: true })')
  if (!p.lacks.includes('media')) { await p.media({ 'prefers-reduced-motion': 'reduce' }); s = await seen(once); ok('and for who wants calm', s === 'text', s); await p.media() }

  // By itself, without anything else that draws.
  const draws = async (ms) => { const n = await run('return term.debug.stats.draws'); await sleep(ms); return await run('return term.debug.stats.draws') - n }
  await run(`document.activeElement.blur(); term.focus()`); await sleep(100)
  let n = await draws(1700); ok('it needs two pictures for each blink', n >= 2 && n <= 5, n)
  await run(`term.write('\\x1b[H\\x1b[2J')`); await sleep(700)
  // The cursor may draw once, when it comes to rest.
  n = await draws(1700); ok('and none once it is gone', n <= 1, n)
}
