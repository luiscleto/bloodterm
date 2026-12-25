// The graphics process can end at any time, for example when a driver is updated.
export default async ({ open, ok, browser }) => {
  const p = await open('/', { width: 900, height: 640 })
  p.expects = /WebGPU|GPU|context/i
  const n = await p.run('return term.debug.stats.draws')
  await browser.send('Browser.crashGpuProcess')
  await p.run(`await new Promise((r) => setTimeout(r, 800)); term.write('still here')`)
  ok('it draws again after the graphics process ended', await p.soon(`term.debug.stats.draws > ${n} && !!term.painter`, 8000) && await p.soon(`Array.from({ length: 34 }, (_, i) => term.debug.rowText(i)).join('').includes('still here')`))
}
