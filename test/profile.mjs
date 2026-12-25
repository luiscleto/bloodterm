// Where the time goes: node test/profile.mjs URL gpu|rows busy|output|swipes|write
import { browse, sleep } from './browser.mjs'
const [, , base, draw = 'gpu', sample = 'busy'] = process.argv
const b = await browse(`${base}?draw=${draw}&show=${sample === 'busy' ? 'busy' : 'log'}`, { width: 390, height: 760, scale: 3, touch: true })
const { run, until, cmd } = b
await until('window.ready'); await sleep(800)
if (sample === 'write') {
  // Bytes a second into the engine, with nothing drawn in between.
  console.log(await run(`let s = ''; for (let i = 0; i < 20000; i++) s += '\\x1b[90m' + i + '\\x1b[0m \\x1b[32mINFO\\x1b[0m request.render #' + i + ' took ' + i % 97 + ' ms\\r\\n'; const u = new TextEncoder().encode(s), r = []; for (let k = 0; k < 7; k++) { const t = performance.now(); for (let i = 0; i < u.length; i += 16384) term.write(u.subarray(i, i + 16384)); r.push(performance.now() - t) } r.sort((a, b) => a - b); return (u.length / 1048576 / r[3] * 1000).toFixed(0) + ' MB/s, ' + (u.length / 1048576).toFixed(1) + ' MB'`))
} else {
  if (sample === 'output') { await run(`document.getElementById('flow').click()`); await sleep(500) }
  await cmd('Profiler.enable'); await cmd('Profiler.setSamplingInterval', { interval: 200 }); await cmd('Performance.enable')
  const m = async () => Object.fromEntries((await cmd('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
  const m0 = await m(); await run(`Object.assign(term.debug.stats, { draws: 0, drawMs: 0 })`)
  await cmd('Profiler.start'); 
  // Quick swipes through the log, or just waiting.
  if (sample === 'swipes') for (let i = 0; i < 8; i++) { await b.swipe(200, 260, 380, { steps: 6, every: 8 }); await sleep(350) } else await sleep(4000)
  const { profile } = await cmd('Profiler.stop'), m1 = await m(), self = new Map(), by = new Map(profile.nodes.map((n) => [n.id, n]))
  profile.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + profile.timeDeltas[i] / 4000) })
  console.log(draw, sample, 'ms per s:', ['ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'TaskDuration'].map((k) => `${k.replace('Duration', '')} ${((m1[k] - m0[k]) * 250).toFixed(0)}`).join(', '), 'draws', JSON.stringify(await run('return term.debug.stats')))
  for (const [k, v] of [...self].filter(([k]) => !/^\((idle|program)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`  ${v.toFixed(1).padStart(6)}  ${k}`)
}
await b.close(); process.exit()
