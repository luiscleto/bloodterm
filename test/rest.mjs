// When nobody types, the computer rests.
import { sleep } from './browser.mjs'
export default async ({ open, ok }) => {
  const p = await open('/', { width: 900, height: 640 }), { run } = p, blinks = () => run(`return document.querySelector('.bt-cursor').classList.contains('blinks')`)
  await run('term.focus()')
  ok('the cursor blinks', await p.soon(`document.querySelector('.bt-cursor').classList.contains('blinks')`))
  // Blinking text must have come to rest too, and be seen.
  await run(`term.write('\\x1b[s\\x1b[1;1H\\x1b[5;31;41;97m\u2588\\x1b[0m\\x1b[u')`)
  // It blinks for 12 s from the last output, and then once more at most.
  await sleep(12800)
  const n = await run('return term.debug.stats.draws')
  await sleep(1000)
  ok('and rests when nobody types, as does everything else', !await blinks() && await run('return term.debug.stats.draws') === n)
  ok('blinking text rests where it can be seen', (await p.colour(await p.cell(0, 0))).every((v) => v > 200))
  await run(`term.write('.')`); await sleep(200)
  const then = await run('return term.debug.stats.draws'); await sleep(1300)
  ok('new output makes it blink again, but not the cursor', await run('return term.debug.stats.draws') - then >= 2 && !await blinks())
  await run('document.activeElement.blur()'); await run('term.focus()')
  if (!p.lacks.includes('focus')) ok('and blinks again when somebody comes back', await p.soon(`document.querySelector('.bt-cursor').classList.contains('blinks')`))
  await run('term.write("\\x1b[2 q")')
  ok('a program can keep it still', await p.soon(`!document.querySelector('.bt-cursor').classList.contains('blinks')`))
  await run(`term.write('\\x1b[!p')`)
  ok('until it resets the terminal', await p.soon('term.debug.state().cursorBlinks'))
}
