// Compares the painters: node test/measure/bench.mjs URL gpu|rows [slower]
// Processor time is that of the page's and the graphics process together, in ms per second, on
// this computer. `slower` slows the page's main thread, as a phone would.
import { launch, sleep } from '../browser.mjs'
import { spawnSync } from 'node:child_process'
const [, , base, draw = 'gpu', slower = '1'] = process.argv
const browser = await launch(), b = await browser.open(`${base}?draw=${draw}`, { width: 390, height: 760, scale: 3, touch: true })
const { run, until, cmd } = b
const out = { draw, slower }
// `bench` leaves a full history. A program that runs on is ended with Ctrl+C.
const start = async (line) => { await run(`term.type('${line}'); term.key('Enter')`); await sleep(500) }
const stop = () => run(`term.type('\\x03')`)
// Processor time from /proc: all threads of the processes under this browser that draw pages.
const cpu = () => {
  const all = spawnSync('ps', ['-eo', 'pid,ppid,args'], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout.split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
  const mine = all.filter((m) => m[3].includes(browser.dir) || all.some((p) => p[1] === m[2] && p[3].includes(browser.dir)))
  let page = 0, gpu = 0
  for (const m of mine) {
    const kind = m[3].match(/--type=(\S+)/)?.[1]
    if (kind !== 'renderer' && kind !== 'gpu-process') continue
    const s = spawnSync('cat', [`/proc/${m[1]}/stat`], { encoding: 'utf8' }).stdout.split(') ')[1]?.split(' ')
    if (!s) continue
    const ms = (Number(s[11]) + Number(s[12])) * 10
    if (kind === 'renderer') page += ms; else gpu += ms
  }
  return { page, gpu }
}
// Runs something for a while and says what it cost.
const during = async (name, ms, act) => {
  await run(`Object.assign(term.debug.stats, { draws: 0, drawMs: 0, worstMs: 0 }); window.gaps = []; window.watching = true; let last = performance.now(); const f = (t) => { if (!watching) return; gaps.push(t - last); last = t; requestAnimationFrame(f) }; ${name === 'idle' ? '' : 'requestAnimationFrame(f)'}`)
  const c0 = cpu(), t0 = performance.now()
  await Promise.all([sleep(ms), act?.()])
  const s = (performance.now() - t0) / 1000, c1 = cpu()
  const r = await run(`watching = false; const g = gaps.slice(3).sort((a, b) => a - b); return { draws: term.debug.stats.draws, each: term.debug.stats.drawMs / Math.max(1, term.debug.stats.draws), worst: term.debug.stats.worstMs, late: g.filter((x) => x > 25).length, frames: g.length, longest: g.at(-1) }`)
  out[name] = { page: Math.round((c1.page - c0.page) / s), gpu: Math.round((c1.gpu - c0.gpu) / s), drawMs: +r.each.toFixed(2), worst: +r.worst.toFixed(1), late: `${r.late}/${r.frames}`, longest: Math.round(r.longest ?? 0), draws: r.draws }
}
const swipe = (dy) => b.swipe([200, dy > 0 ? 250 : 600], 0, dy)
try {
  await until('window.ready')
  await start('bench'); await until(`shell.state === 'line'`)
  await cmd('Emulation.setCPUThrottlingRate', { rate: Number(slower) })
  if (await run('return term.painter') !== draw) throw Error('other painter')
  // How far swipes glide after the finger has left.
  const glides = []
  for (let i = 0; i < 8; i++) { await swipe(300); const a = await run('return term.debug.pane.scrollTop'); await sleep(450); glides.push(Math.round(a - await run('return term.debug.pane.scrollTop'))) }
  out.glides = glides.join(' ')
  // Until the last glide has ended.
  await sleep(3500); await run('term.toLatest()'); await sleep(500)
  await during('idle', 3000)
  await during('swipes', 5000, async () => { for (let i = 0; i < 9; i++) { await swipe(i % 3 === 2 ? -300 : 300); await sleep(420) } })
  await run('term.toLatest()'); await start('tail -f log.txt')
  await during('output', 4000)
  await stop(); await start('top')
  await during('busy', 5000)
  await stop()
  // Starting: a second terminal on the page, from nothing to its first picture.
  out.start = await run(`const { openTerminal } = await import('/web/terminal.js'); const t = []; for (let i = 0; i < 5; i++) { const d = document.createElement('div'); d.style.height = '300px'; document.body.append(d); const t0 = performance.now(); const x = await openTerminal(d, { painter: '${draw}' }); x.write('hello'); await x.debug.drawNow(); t.push(performance.now() - t0); x.close(); d.remove() } return t.map((x) => Math.round(x)).join(' ')`)
  out.memoryMB = Math.round(await run('return term.debug.memory()') / 1e6)
  out.errors = b.logs.filter((l) => /THROWN|error/i.test(l) && !/404/.test(l)).slice(0, 3)
} finally { await browser.close() }
console.log(JSON.stringify(out, null, 1).replace(/\n\s{2,}/g, ' ').replace(/\n \}/g, ' }'))
