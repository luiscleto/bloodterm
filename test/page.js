// A page with nothing but two places for terminals. Tests open and use them.
import { openTerminal } from '../web/terminal.js'
window.open_ = async (id, options = {}) => {
  const heard = [], decoder = new TextDecoder()
  const on = Object.fromEntries(['Title', 'Folder', 'Bell', 'Notify', 'Progress', 'Mark', 'Copy', 'Find', 'Modifiers', 'Size', 'Selection', 'Following', 'Scroll', 'LinkHover', 'Focus', 'Painter'].map((k) => [`on${k}`, (v) => heard.push([k, v])]))
  const term = await openTerminal(document.getElementById(id), { onData: (b, from) => heard.push(['Data', decoder.decode(b)], ['From', from]), ...on, ...options })
  term.heard = (kind) => heard.filter(([k]) => k === kind).map(([, v]) => v)
  return term
}
window.ready = true
