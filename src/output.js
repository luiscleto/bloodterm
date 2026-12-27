// Output that waits, and whose turn it is. A flood of it is worked through a little at a time, so
// that the page gets its pictures; all terminals of a page share that time, and so do searches.

// So long at a time for all together, and for one of them, in ms.
export const MOST = 8
const EACH = 4

// What waits, the one that waited longest first.
const queue = new Set()
let gate = null, asked = false
// Between timers every browser draws; between messages Firefox often doesn't. But timers hardly run on
// a page that nobody sees, and there is nothing to draw.
const ask = () => {
  if (asked || !queue.size) return
  asked = true
  if (!document.hidden) { setTimeout(turn, 0); return }
  if (!gate) { gate = new MessageChannel(); gate.port1.onmessage = turn }
  gate.port2.postMessage(0)
}
const turn = () => {
  asked = false
  const until = performance.now() + MOST
  // One that throws has left its place at the front, so the others follow in the next turn.
  try {
    for (const work of queue) { work(Math.min(until, performance.now() + EACH)); if (performance.now() >= until) break }
  } finally { ask() }
}

// Calls `work` once, with the time until when it may work. If there is more to do it lines up again.
export const lineUp = (work) => { queue.add(work); ask() }
export const lineOut = (work) => { queue.delete(work) }

// `take` works on a part from a position on and returns how many bytes that was. `took` is called
// after each turn.
export function output(take, took) {
  const parts = []
  let waiting = 0, done = 0
  const end = () => { parts.length = waiting = done = 0; lineOut(work) }
  const work = (until) => {
    lineOut(work)
    try {
      do {
        const { bytes, then } = parts[0], n = take(bytes, done)
        waiting -= n; done += n
        // Never before `add` has returned: hosts count what they wrote after they wrote it.
        if (done >= bytes.length) { parts.shift(); done = 0; if (then) queueMicrotask(then) }
      } while (parts.length && performance.now() < until)
    } catch (e) { end(); throw e } // The core has ended, and nothing will take the rest.
    if (parts.length) lineUp(work)
    took()
  }
  return {
    get waiting() { return waiting },
    // Works at once if nothing waits. `then` is called once these bytes are done.
    add(bytes, then) { parts.push({ bytes, then }); waiting += bytes.length; if (!queue.has(work)) work(performance.now() + MOST) },
    // Works through all that waits, however long that takes.
    finish() { if (parts.length) work(Infinity) },
    end,
  }
}
