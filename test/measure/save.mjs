// How large a full, coloured history is when saved, and how long saving and taking it back last:
// node test/measure/save.mjs [rows] [cols]
import { gzipSync } from 'node:zlib'
import { openHeadless } from '../../web/headless.js'
const [, , rows = '10000', cols = '100'] = process.argv, size = { cols: Number(cols), rows: 40, history: Number(rows) }
const line = (i) => `\x1b[2m12:${String(i % 60).padStart(2, '0')}\x1b[0m \x1b[${31 + i % 6}mINFO\x1b[0m request \x1b[1m${i}\x1b[0m \x1b[38;5;${i % 256}mGET /files/${i * 7919 % 100003}\x1b[0m took \x1b[38;2;${i % 256};120;80m${i % 997} ms\x1b[0m\r\n`
const t = await openHeadless(size), u = await openHeadless(size), text = Array.from({ length: size.rows + size.history }, (_, i) => line(i)).join('')
const timed = (work) => { const all = Array.from({ length: 9 }, () => { const t0 = performance.now(); work(); return performance.now() - t0 }).sort((a, b) => a - b); return `${all[4].toFixed(1)} ms` }
t.write(text)
const was = t.text()
let saved
console.log(`save: ${timed(() => { saved = t.save() })}, ${(saved.length / 1e6).toFixed(2)} MB, ${(gzipSync(saved, { level: 9 }).length / 1e3).toFixed(0)} KB with gzip`)
console.log(`taking it back: ${timed(() => u.restore(saved))}; the program's own ${(text.length / 1e6).toFixed(2)} MB: ${timed(() => t.write(text))}`)
u.restore(saved)
console.log(`the same again: ${u.text() === was}`)
