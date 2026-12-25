// Takes pictures of the demo into test/out: node test/look.mjs URL
import { browse, sleep } from './browser.mjs'
const [, , base] = process.argv, out = (n) => new URL(`out/${n}.png`, import.meta.url).pathname
const views = { desk: { width: 1180, height: 760, scale: 1 }, phone: { width: 390, height: 760, scale: 2, touch: true } }
for (const [view, size] of Object.entries(views)) {
  const b = await browse(`${base}?draw=gpu`, size)
  const show = async (s, more = '') => { await b.run(`const e = document.getElementById('sample'); e.value = '${s}'; e.onchange(); ${more}`); await sleep(500) }
  await b.until('window.ready'); await sleep(400); await b.run('term.focus()'); await sleep(200)
  await b.shot(out(`${view}-welcome-gpu`))
  await b.run(`await term.usePainter('rows')`); await show('welcome'); await b.shot(out(`${view}-welcome-rows`)); await b.run(`await term.usePainter('gpu')`)
  await show('log', `term.openFind(); const i = document.querySelector('.bt-find input'); i.value = 'error'; i.dispatchEvent(new Event('input')); term.findNext(-1); term.findNext(-1)`); await b.shot(out(`${view}-find`))
  await b.run('term.closeFind()'); await show('colours'); await b.shot(out(`${view}-colours`))
  if (view === 'phone') {
    await show('welcome'); await b.finger('touchStart', 130, 370); await sleep(600); await b.finger('touchMove', 200, 470); await sleep(100); await b.finger('touchEnd'); await sleep(300); await b.shot(out('phone-pick'))
    await show('extras'); await b.run('term.clearSelection()'); await sleep(200); await b.finger('touchStart', 40, 75); await b.finger('touchEnd'); await sleep(400); await b.shot(out('phone-link'))
  } else for (const t of ['Blood Light', 'Tokyo Night']) { await b.run(`const e = document.getElementById('theme'); e.value = '${t}'; e.onchange()`); await show('welcome', 'term.selectOutput(18)'); await b.shot(out(`desk-${t.replace(' ', '-').toLowerCase()}`)) }
  for (const l of b.logs) console.log(view, l.slice(0, 300))
  await b.close()
}
process.exit()
