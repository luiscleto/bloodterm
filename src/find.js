// Finding text: the matches in view get a colour, one of them is the current one, and all are
// marked beside the scroll bar.
import { make } from './dom.js'
import { findBar } from './findbar.js'
import { patterns, plain } from './match.js'
import { MOST, lineOut, lineUp } from './output.js'

// Output may keep coming, so matches are looked up again only this long after it, in ms.
const AFTER_OUTPUT = 250
// While a long search is under way, what it has so far is told this often, in ms.
const SO_FAR = 100
// Marks beside the scroll bar: more than these couldn't be told apart.
const MOST_MARKS = 8192
// A match can start this many rows above the view and still reach into it.
const REACH = 8

export function finder(t) {
  const { o, core, layout } = t, { over, frame } = t.el, later = t.timer(), slow = t.timer(), pool = []
  const ruler = make('canvas', 'bt-ruler', frame, { 'aria-hidden': 'true' })
  ruler.hidden = true
  // `ruled` says what the ruler shows; null draws it again.
  let text = '', how = {}, count = 0, index = -1, current = null, ruled = null, target = 0, stale = false

  // The search under way: 'new' shows its matches as they come, 'again' only when it has them all.
  let seeking = '', above = 0, told = 0
  // Why a pattern search failed; the active matcher; matches collected for the current piece (null between pieces).
  let why = '', matcher = null, pieceHits = null, waits = null

  const result = () => ({ count, index, ...(why && { wrong: true, why }), ...(seeking === 'new' && { searching: true }) })
  const tally = () => { const was = above; ({ count, above } = core.tally()); return above - was }
  const settle = () => { told = performance.now(); current = index < 0 ? null : core.match(index); ruled = null; bar.tell(result()); o.onFind?.(result()); t.schedule() }
  // The number of the match at or after a cell.
  const from = (place, col) => {
    const near = core.found(place, 512)
    return near.find((m) => m.place > place || m.col >= col)?.index ?? (near.length ? near.at(-1).index + 1 : count)
  }
  const viewEnd = () => layout.topPlace() + layout.whole()
  // Goes to the nearest match above the view's end, as the newest output matters most; else to the
  // first below.
  const choose = () => {
    if (!count || (!above && seeking)) return
    index = Math.max(0, from(target, 0) - 1)
    current = core.match(index)
    layout.reveal(current.place)
  }
  // Looks on until a time. Returns whether there is more to do, or null if it failed.
  const lookOn = (until) => {
    do {
      if (!pieceHits) {
        const text = core.piece()
        if (!text.length) return false
        matcher.begin(text)
        pieceHits = []
      }
      let all
      try { all = matcher.more(pieceHits) } catch (e) { broke(e); return null }
      if (all) { core.takeFound(pieceHits, matcher.byByte); pieceHits = null }
    } while (performance.now() < until)
    return true
  }
  const work = (until) => {
    lineOut(work)
    const kind = seeking, more = lookOn(until)
    if (more === null) return
    if (!more) seeking = ''
    if (kind === 'new') {
      // Those found above come before it.
      const by = tally()
      if (!count) index = -1; else if (index >= 0) index += by; else choose()
    } else if (!more) {
      tally()
      // The one that was current still is, if it is still there.
      index = !count ? -1 : Math.min(current ? from(current.place, current.col) : count - 1, count - 1)
    }
    if (more) lineUp(work)
    if (!more || (kind === 'new' && performance.now() - told >= SO_FAR)) settle()
    if (!more && stale) f.changed()
  }
  const stop = () => {
    // Stopping mid-piece leaves the stateful matcher at that offset, so discard it.
    if (pieceHits) { matcher?.end(); matcher = null }
    seeking = ''; stale = false; pieceHits = waits = null; slow.clear(); lineOut(work)
  }
  const fail = (reason, e) => {
    if (e) console.warn('bloodterm: no search with patterns.', e)
    stop(); core.forgetFound(); why = reason; count = above = 0; index = -1; settle()
  }
  const broke = (e) => { patterns.forget(); matcher = null; fail('failed', e) }
  const begin = (kind) => {
    stop()
    if (kind === 'new') { core.forgetFound(); why = ''; index = -1; current = null; count = above = 0; target = viewEnd(); told = performance.now() }
    if (!text) { settle(); return }
    seeking = kind
    if (how.pattern && !matcher && !patterns.ready) { wait(); return }
    try { matcher ??= how.pattern ? patterns.matcher(text, how) : plain(text, how) } catch (e) { broke(e); return }
    if (typeof matcher === 'string') { const reason = matcher; matcher = null; fail(reason); return }
    core.seek(viewEnd(), kind === 'again')
    work(performance.now() + MOST)
  }
  // Patterns have to be loaded first. Another search meanwhile takes the place of this one.
  const wait = () => {
    const mine = waits = {}
    slow.set(settle, SO_FAR)
    patterns.load(o.wasm).then(() => { if (waits === mine) begin('new') }, (e) => { if (waits === mine) fail('failed', e) })
  }
  const drop = () => { stop(); matcher?.end(); matcher = null }

  const drawRuler = (first, end) => {
    const h = layout.seen.height + 2 * o.paddingY, key = count ? `${first} ${end} ${h}` : ''
    if (key === ruled) return
    ruled = key
    ruler.hidden = !key
    if (!key) return
    const style = getComputedStyle(frame), g = ruler.getContext('2d')
    ruler.width = 12; ruler.height = h * 2
    const y = (place) => Math.floor((place - first) / (end - first) * (h * 2 - 4))
    g.fillStyle = style.getPropertyValue('--bt-match')
    let last = -1
    for (const m of core.found(first, MOST_MARKS)) { const at = y(m.place); if (at !== last) g.fillRect(4, last = at, 8, 3) }
    g.fillStyle = style.getPropertyValue('--bt-accent')
    if (current) g.fillRect(0, y(current.place) - 2, 12, 7)
  }
  const drawMatches = (s, { top, count: rows }) => {
    let used = 0
    const { w, h } = layout.cell
    for (const m of count ? core.found(Math.max(0, top - REACH), 1024) : []) {
      if (m.place >= top + rows) break
      // One that goes on in the next row is one box per row.
      for (let place = m.place, col = m.col, left = m.cells; left > 0; place++, col = 0) {
        const n = Math.min(left, s.cols - col)
        left -= n
        if (place < top || place >= top + rows) continue
        const el = pool[used] ??= make('div', '', over), p = layout.at(place, col)
        used++
        el.hidden = false
        el.className = m.index === index ? 'bt-match now' : 'bt-match'
        el.style.cssText = `left:${p.x}px;top:${p.y}px;width:${n * w}px;height:${h}px`
      }
    }
    for (let i = used; i < pool.length; i++) pool[i].hidden = true
  }

  const f = {
    get any() { return count > 0 },
    find(next, more = {}) { text = next; how = more; later.clear(); drop(); begin('new'); return result() },
    // 1 goes to the next match below, -1 to the next above; round at the ends, once these are known.
    step(by) {
      // After a new size there are none until it has searched again.
      if (index < 0 || !core.match(index)) return result()
      index = seeking === 'new' ? Math.max(0, Math.min(count - 1, index + by)) : (index + by + count) % count
      settle()
      layout.reveal(current.place)
      return result()
    },
    clear() { f.find('') },
    open() { const picked = core.picked(); bar.open(picked.length < 100 && !picked.includes('\n') ? picked : '') },
    close: () => bar.close(),
    // After output. A search under way goes on first, or while output keeps coming none would ever end.
    changed() { if (seeking) stale = true; else if (text && !why) { stale = false; later.set(() => begin('again'), AFTER_OUTPUT) } },
    // After a new size, or when all is new: every place is another.
    moved() { if (text && !why) { const kind = seeking === 'new' ? 'new' : 'again'; stop(); later.set(() => begin(kind), 0) } },
    end: drop,
    draw(s, range) { drawRuler(s.dropped, layout.end(s)); drawMatches(s, range) },
  }
  const bar = findBar(t, f)
  return f
}
