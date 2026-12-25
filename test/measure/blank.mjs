// Films very fast swipes through the log and counts pictures with an empty band: rows that weren't
// ready when they came into view. node test/measure/blank.mjs URL gpu|rows [slower] [swipes]
// One or two swipes are ordinary; nine quick ones add up to more speed than most people reach.
import { spawnSync } from 'node:child_process'
import { launch, sleep } from '../browser.mjs'
const [, , base, draw, slower = '1', swipes = '9'] = process.argv
const browser = await launch(), b = await browser.open(`${base}?draw=${draw}`, { width: 390, height: 760, scale: 1, touch: true })
const films = []
try {
  await b.until('window.ready')
  await b.run(`term.type('bench'); term.key('Enter')`); await sleep(300); await b.until(`shell.state === 'line'`)
  const r = await b.run('const r = term.debug.pane.getBoundingClientRect(); return { y: Math.ceil(r.y), h: Math.floor(r.height), cell: parseFloat(getComputedStyle(term.element).getPropertyValue("--bt-h")) }')
  // Every row of the log starts with text in its first columns, but a wrapped one may be short.
  await b.cmd('Emulation.setCPUThrottlingRate', { rate: Number(slower) })
  b.hear('Page.screencastFrame', (f) => { films.push(f.data); void b.cmd('Page.screencastFrameAck', { sessionId: f.sessionId }) })
  await b.cmd('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 1 })
  let fastest = 0
  for (let i = 0; i < Number(swipes); i++) { await b.swipe([200, 260], 0, 380); const a = await b.run('return [term.debug.pane.scrollTop, performance.now()]'); await sleep(110); const z = await b.run('return [term.debug.pane.scrollTop, performance.now()]'); fastest = Math.max(fastest, (a[0] - z[0]) / (z[1] - a[1])) }
  await sleep(700)
  await b.cmd('Page.stopScreencast')
  let empty = 0, worst = 0
  for (const f of films) {
    const g = spawnSync('ffmpeg', ['-v', 'error', '-f', 'mjpeg', '-i', '-', '-vf', `crop=200:${r.h}:4:${r.y}`, '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { input: Buffer.from(f, 'base64'), maxBuffer: 1 << 24 }).stdout
    let run = 0, most = 0
    for (let y = 0; y < r.h; y++) { let hi = 0; for (let x = 0; x < 200; x++) hi = Math.max(hi, g[y * 200 + x]); run = hi < 60 ? run + 1 : 0; most = Math.max(most, run) }
    if (most > r.cell * 2.2) empty++
    worst = Math.max(worst, most)
  }
  console.log(`${draw} slowed ${slower}x, ${swipes} swipes: ${empty} of ${films.length} pictures with an empty band, the largest ${Math.round(worst)} of ${r.h} px, at up to ${fastest.toFixed(1)} px/ms`)
} finally { await browser.close() }
