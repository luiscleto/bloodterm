// When nobody types, the computer rests.
import { sleep } from './browser.mjs'
export default async ({ open, ok }) => {
  const p = await open('/', { width: 900, height: 640 }), { run } = p, blinks = () => run(`return document.querySelector('.bt-cursor').classList.contains('blinks')`)
  await run('term.focus(); term.write("\\x1b[1 q")'); await p.type('x')
  ok('the cursor blinks', await p.soon(`document.querySelector('.bt-cursor').classList.contains('blinks')`))
  await sleep(12300)
  const n = await run('return term.debug.stats.draws')
  await sleep(1000)
  ok('and rests when nobody types, as does everything else', !await blinks() && await run('return term.debug.stats.draws') === n)
}
