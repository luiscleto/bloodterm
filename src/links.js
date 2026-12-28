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
  let now = null, version = 0, moved = -SETTLING, landed = null
  // A press counts from when it came down, however long it is held: it was aimed at what was there then.
  t.listen(foot, 'pointerdown', (e) => { landed = e.timeStamp }, { capture: true })
  t.listen(foot, 'pointercancel', () => { landed = null }, { capture: true })

  // Only addresses that can't run anything here, unless the host says otherwise.
  const allowed = (uri) => { const u = !/[\x00-\x1f\x7f]/.test(uri) && parse(uri); return !!u && o.schemes.includes(u.protocol.slice(0, -1)) }
  // Shows where a link leads as the browser understands it: first, and always whole, whose server
  // that is; a name before an @ would only mislead. Then the rest, without characters that turn text around.
  const parts = (uri, own) => {
    const u = own ? null : parse(uri)
    return u && /^https?:$/.test(u.protocol) ? [u.origin, u.pathname + u.search + u.hash] : ['', u?.href ?? uri]
  }
  // What only this reading has is marked: the end of the server's name, or if they have the same, of the rest.
  const show = (el, uri, { own, other } = {}) => {
    const [host, rest] = parts(uri, own), [host2, rest2] = other ? parts(other) : [host, rest]
    const put = (tag, text, marks, text2) => {
      const part = make(tag, '', el)
      let n = 0
      while (n < text.length && (!marks || text[n] === text2[n])) n++
      part.textContent = text.slice(0, n)
      if (n < text.length) make('mark', '', part).textContent = text.slice(n)
    }
    el.replaceChildren()
    put('b', host, true, host2)
    put('span', rest, host === host2, rest2)
  }
  // The card has a row for each reading of an address, the likelier one first.
  const row = (pick) => {
    const el = make('div', 'bt-reading', card, { role: 'group' }), address = make('span', 'bt-address', el)
    const act = (does) => (e) => { if (!l.settled(e)) return; const link = now; l.close(); if (link) does(link, e) }
    t.button(el, o.words.open, act((link, e) => l.open({ ...link, uri: pick(link) }, e)))
    t.button(el, o.words.copy, act((link) => void t.select.copyText(pick(link))))
    return {
      el,
      show(link, other) {
        address.classList.remove('bt-long')
        // Read out as it is shown: a name before an @ would mislead here too.
        el.setAttribute('aria-label', parts(pick(link), link.own).join(''))
        show(address, pick(link), { own: link.own, other })
      },
      // Scrolls to what matters in a long one: the server, and then where two readings differ.
      reach(two) {
        const [host, rest] = address.children, mark = rest.firstElementChild
        address.scrollTop = 0
        if (address.scrollHeight <= address.clientHeight) return
        // Whose server it is, the end of its name says.
        const hidden = host.getBoundingClientRect().bottom - address.getBoundingClientRect().bottom
        if (hidden > 0) { address.scrollTop = hidden + 8; return }
        if (!two || host.querySelector('mark')) return
        address.classList.add('bt-long')
        rest.scrollTop = mark ? mark.getClientRects()[0].top - rest.getBoundingClientRect().top - rest.clientHeight / 2 : rest.scrollHeight
      },
    }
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
      const uris = found ? [found.uri, found.other].filter((uri) => uri && allowed(uri)) : []
      if (uris.length) return { ...found, uri: uris[0], other: uris[1] ?? '' }
      return o.findLinks ? hostLink(p) : null
    },
    // Goes up when what was found before may be out of date.
    get version() { return version },
    get asking() { return !card.hidden },
    // Whether a click was meant for what is there now. One from the keyboard or a screen reader may have no press before it.
    settled(e) { const at = (e.detail && landed) || performance.now(); landed = null; return at - moved >= SETTLING },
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
      if (link.other) { card.append(second.el); second.show(link, link.uri); second.reach(true) } else second.el.remove()
      first.reach(!!link.other)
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
