// Links under the mouse or a finger: which one, its underline, where it leads, and opening it.
import { make } from './dom.js'

const same = (a, b) => a === b || (a && b && a.uri === b.uri && a.from.place === b.from.place && a.from.col === b.from.col)
const before = (a, b) => a.place < b.place || (a.place === b.place && a.col < b.col)
const inside = (p, l) => !before(p, l.from) && !before(l.to, p)

const parse = (uri) => { try { return new URL(uri) } catch { return null } }

// ms after the card came or went in which a second tap, meant for what was there before, does nothing.
const SETTLING = 600

export function links(t) {
  const { o, core } = t, { foot, over } = t.el
  const lines = [0, 1, 2].map(() => make('div', 'bt-link', over)), tip = make('div', 'bt-panel bt-tip', foot, { 'aria-hidden': 'true' })
  const card = make('div', 'bt-panel bt-bar bt-card', foot, { role: 'toolbar', 'aria-label': o.words.link })
  tip.hidden = card.hidden = true
  let now = null, version = 0, moved = -SETTLING

  // Only addresses that can't run anything here, unless the host says otherwise.
  const allowed = (uri) => { const u = !/[\x00-\x1f\x7f]/.test(uri) && parse(uri); return !!u && o.schemes.includes(u.protocol.slice(0, -1)) }
  // Shows where a link leads as the browser understands it: first, and always whole, whose server
  // that is; a name before an @ would only mislead. Then the rest, without characters that turn text around.
  const parts = (uri, own) => {
    const u = own ? null : parse(uri)
    return u && /^https?:$/.test(u.protocol) ? [u.origin, u.pathname + u.search + u.hash] : ['', u?.href ?? uri]
  }
  // What only this reading has is marked.
  const show = (el, uri, { own, other } = {}) => {
    const [host, rest] = parts(uri, own), [host2, rest2] = other ? parts(other) : [host, rest]
    let same = 0
    while (same < rest.length && rest[same] === rest2[same]) same++
    el.replaceChildren()
    make('b', '', el).textContent = host
    const span = make('span', '', el)
    span.textContent = rest.slice(0, same)
    if (host === host2 && same < rest.length) make('mark', '', span).textContent = rest.slice(same)
  }
  // The card has a row for each reading of an address, the likelier one first.
  const row = (pick) => {
    const el = make('div', 'bt-reading', card, { role: 'group' }), address = make('span', 'bt-address', el)
    const act = (does) => (e) => { if (!l.settled) return; const link = now; l.close(); if (link) does(link, e) }
    t.button(el, o.words.open, act((link, e) => l.open({ ...link, uri: pick(link) }, e)))
    t.button(el, o.words.copy, act((link) => void t.select.copyText(pick(link))))
    return { el, show(link, other) { el.setAttribute('aria-label', pick(link)); show(address, pick(link), { own: link.own, other }) } }
  }
  // The host's own: file names, numbers of issues. It gets the whole line and says where they are,
  // in units of its text, where some characters count twice.
  const hostLink = (p) => {
    const line = core.lineAround(p.place), index = []
    let n = 0
    for (const c of line.text) { for (let k = 0; k < c.length; k++) index.push(n); n++ }
    for (const f of o.findLinks(line.text) ?? []) {
      const from = line.cell(index[f.from]), to = line.cell(index[f.to - 1])
      if (from && to && inside(p, { from, to })) return { from, to, uri: f.uri, own: true }
    }
    return null
  }
  const l = {
    // The link at a cell, or null.
    at(p) {
      const found = core.link(p.place, p.col)
      if (found && allowed(found.uri)) return found.other && !allowed(found.other) ? { ...found, other: '' } : found
      return o.findLinks ? hostLink(p) : null
    },
    // Goes up when what was found before may be out of date.
    get version() { return version },
    get asking() { return !card.hidden },
    get settled() { return performance.now() - moved >= SETTLING },
    // Returns whether that changed anything.
    show(link) {
      if (same(link, now)) return false
      now = link; version++
      tip.hidden = !link || l.asking
      if (link) show(tip, link.uri, { own: link.own })
      o.onLinkHover?.(link?.uri ?? null)
      return true
    },
    // A tapped link is asked about first, with its address: its text can say something else.
    ask(link) {
      moved = performance.now(); now = link; tip.hidden = true; card.hidden = false
      first.show(link, link.other)
      if (link.other) { card.append(second.el); second.show(link, link.uri) } else second.el.remove()
      t.schedule()
    },
    // A clicked one only if it can be read in two ways.
    follow(link, e) { if (link.other) l.ask(link); else l.open(link, e) },
    open(link, e) { if (o.onLink) o.onLink(link.uri, e); else if (!link.own) window.open(link.uri, '_blank', 'noopener,noreferrer') },
    close() { if (l.asking) moved = performance.now(); card.hidden = true; if (l.show(null)) t.schedule() },
    // What the link was on may have changed.
    wrote() { version++; if (now && !l.asking) l.show(null) },
    draw(s) { t.overlay.boxes(lines, now && [now.from, now.to], now?.right ?? s.cols, false, now?.left) },
  }
  const first = row((link) => link.uri), second = row((link) => link.other)
  return l
}
