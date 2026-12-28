// tmux's windows as tabs and its panes as terminals, for `tmux -CC` (control mode):
//
//   import { openTerminal } from 'bloodterm/tmux.js'      // in place of 'bloodterm'
//
// tmux owns everything: a click only sends a command, and what is shown changes when tmux says so.
// What it says comes through `onTmux` (term/tmux.blood reads it), commands go out through `onData`.
// Answers and what panes print arrive in the order in which they happened. So whatever is heard is
// dealt with at once, and never after a promise.
import { lifetime, make } from './dom.js'
import { withDefaults } from './options.js'
import { openTerminal as open } from './terminal.js'
import { applyTheme } from './theme.js'
import { capture, layoutOf, pasted, quote, redraw } from './tmuxtext.js'

const WORDS = {
  windows: 'tmux windows', add: 'New window', more: 'More', other: 'Next pane',
  right: 'Split right', down: 'Split down', zoom: 'Zoom', rename: 'Rename window', shut: 'Close pane', shutWindow: 'Close window', detach: 'Detach', sure: 'Close?',
}
const MOST_WINDOWS = 500, LONGEST_NAME = 100
// The panes of so many windows, those shown last, stay as they are. Others are fetched again.
const KEPT = 4
// So many typed bytes go into one command.
const PIECE = 300
// Narrower than this, in pixels, one pane is shown at a time.
const NARROW = 600
// tmux skips what a pane printed if this page is so many seconds behind, and the pane is fetched again.
const BEHIND = 5
// How long tmux may take to detach, in ms. After that it is taken for gone.
const GONE = 3000
// If tmux doesn't name its session in so many ms, it has been running before this page came, see `hail`.
const SOON = 300
// How long tmux may take to answer for the first time.
const NOBODY = 8000
// The mark of windows that were zoomed here, because the screen is narrow.
const OURS = '@bloodterm-zoomed'
const LIST = `list-windows -F '#{window_id} #{window_active} #{pane_id} #{?${OURS},1,0} #{session_attached} #{window_layout} #{window_visible_layout} #{window_name}'`

// What a host calls on its terminal goes to the pane in front.
const TO_PANE = ['focus', 'key', 'type', 'paste', 'stopGlide', 'holdModifiers', 'modifiers', 'selection', 'selectionHtml', 'selectAll', 'clearSelection', 'copy', 'selectOutput',
  'state', 'row', 'select', 'toRow', 'clear', 'find', 'findNext', 'clearFind', 'openFind', 'closeFind', 'following', 'toLatest', 'scrollLines', 'scrollPages', 'toPrompt', 'text', 'output', 'html']
// What only the pane in front tells the host.
const FROM_FRONT = ['onFolder', 'onProgress', 'onMark', 'onFind', 'onSelection', 'onFollowing', 'onModifiers']

const encoder = new TextEncoder()
const secret = () => `bloodterm-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`

export async function openTerminal(host, options = {}) {
  const o = withDefaults(options)
  let view = null, title = ''
  const hooks = {
    onTitle(text) { title = text; o.onTitle?.(text) },
    onFontSize(px) { o.fontSize = px; o.onFontSize?.(px) },
    onTmux(e) {
      if (e.kind === 'start') view = tmuxView(host, own, o)
      view?.hear(e)
      if (e.kind === 'end' && view) { view.close(); view = null; o.onTitle?.(title) }
      o.onTmux?.(e)
    },
  }
  const term = await open(host, { ...options, ...hooks })
  // The terminal's own functions, for here.
  const parts = Object.getOwnPropertyDescriptors(term), own = Object.defineProperties({}, parts)
  for (const name of TO_PANE) Object.defineProperty(term, name, { get: () => (view?.front ?? own)[name] })
  const setOptions = (more) => {
    own.setOptions({ ...more, ...Object.fromEntries(Object.keys(hooks).filter((k) => k in more).map((k) => [k, hooks[k]])) })
    Object.assign(o, more)
    view?.setOptions(more)
  }
  return Object.defineProperties(term, Object.getOwnPropertyDescriptors({
    setOptions, setTheme: (theme) => setOptions({ theme }),
    usePainter(name) { o.painter = name; view?.usePainter(name); return own.usePainter(name) },
    get waiting() { return own.waiting + (view?.waiting ?? 0) },
    // tmux isn't told to detach: a server may keep the session for the next page.
    close() { view?.giveBack(); view?.close(); view = null; own.close() },
  }))
}

function tmuxView(host, own, o) {
  const words = { ...WORDS, ...o.words }, life = lifetime(), coarse = matchMedia('(pointer: coarse)')
  const el = make('section', 'bt bt-tmux', null, { 'aria-label': 'tmux' }), bar = make('div', 'bt-tmux-bar', el)
  const tabs = make('div', 'bt-tmux-tabs', bar, { role: 'group', 'aria-label': words.windows }), body = make('div', 'bt-tmux-body', el)
  const note = make('div', 'bt-panel bt-tmux-note', el, { role: 'status' }), noting = life.timer(), leaving = life.timer(), joining = life.timer()
  // By their numbers. `at` is the window in use, `front` the pane that is in front of the user.
  const windows = new Map(), panes = new Map()
  let at = null, front = null, session = '', started = false, alone = true
  note.hidden = true

  // ---- Talking to tmux
  // After `detach-client` a shell can be listening, so that is the last thing said.
  let left = false
  const asked = []
  // The first thing asked, by a word of its own. A terminal that was saved can be in control mode already, and
  // then what comes before the answer is for the page that was there before.
  let token = ''
  const hail = (then) => {
    token = secret()
    tell([`display-message -p '${token} #{session_id}'`], then)
  }
  // Commands of one line are done at once. If one fails, tmux leaves out the rest. `then` gets the answers.
  const tell = (commands, then, from = 'terminal', word = '') => {
    if (left) return
    asked.push({ left: commands.length, answers: [], then, word })
    o.onData?.(encoder.encode(`${commands.join(' ; ')}\n`), from)
  }
  const answered = (answer) => {
    const q = asked[0]
    if (!q || (token && !answer.text.startsWith(token))) return
    token = ''
    q.answers.push(answer)
    if (answer.ok && --q.left) return
    asked.shift()
    q.then?.(q.answers)
  }
  // Before tmux 3.7, captured rows aren't numbered, so a pane's content could include a fake `%end`
  // line and spoof tmux replies. `fetch` follows `capture-pane` with a random sentinel (`q.word`)
  // and buffers events here until that sentinel answer arrives. If tmux's real `%end`/`%error` leaks
  // as news or the answer count doesn't match, detach.
  let held = null
  const hold = (e) => {
    held.push(e)
    if (e.kind === 'end' || /^%(end|error) /.test(e.kind === 'news' ? e.text : '')) { held = null; leave(); return }
    const q = asked[0]
    if (e.kind !== 'answer' || e.text !== `${q.word}\n`) return
    const all = held, answers = all.filter((e) => e.kind === 'answer').slice(0, -1), last = answers.pop()
    held = null
    if (!last || !answers.every((a) => a.ok) || answers.length + 1 > q.left || (last.ok && answers.length + 1 < q.left)) { leave(); return }
    q.word = ''
    all.forEach(heard)
  }
  const heard = ({ kind, ...e }) => {
    if (kind === 'output') { const p = panes.get(e.pane); if (p?.ready) p.term.write(e.bytes) }
    else if (kind === 'answer') answered(e)
    else if (kind === 'news') { const space = `${e.text} `.indexOf(' '); NEWS[e.text.slice(1, space)]?.(e.text.slice(space + 1)) }
  }
  const say = (text) => { note.textContent = text.slice(0, 200); note.hidden = false; noting.set(() => { note.hidden = true }, 4000) }
  // What the user asked for.
  const act = (...commands) => { if (!o.readOnly) tell(commands, (all) => { if (!all.at(-1).ok) say(all.at(-1).text) }, 'user') }

  // ---- Windows
  let loading = false, stale = false
  const load = () => {
    if (loading) { stale = true; return }
    loading = true
    tell([LIST], ([{ ok, text }]) => {
      loading = false
      if (ok) take(text)
      if (stale) { stale = false; load() }
    })
  }
  const take = (list) => {
    const was = new Map(windows)
    windows.clear()
    for (const line of list.split('\n').slice(0, MOST_WINDOWS)) {
      const [, id, now, active, ours, clients, whole, seen, name] = line.match(/^@(\d{1,9}) ([01]) %(\d{1,9}) ([01]) (\d+) (\S+) (\S+) (.*)$/) ?? []
      const all = layoutOf(whole), some = layoutOf(seen)
      if (!all || !some) continue
      const w = was.get(Number(id)) ?? { id: Number(id), shownAt: 0, busy: false }
      Object.assign(w, { name, active: Number(active), ours: ours === '1', whole: all, seen: some })
      windows.set(w.id, w)
      if (now === '1') at = w.id
      alone = Number(clients) < 2
    }
    for (const w of was.values()) if (!windows.has(w.id)) w.tab?.remove()
    for (const w of windows.values()) fitPanes(w)
    changed()
  }
  const zoomed = (w) => w.seen.panes.length < w.whole.panes.length
  // At once, because what a pane prints next is for its new size.
  const fitPanes = (w) => {
    for (const { id, cols, rows } of w.seen.panes) {
      const p = panes.get(id)
      if (p) { Object.assign(p, { cols, rows }); p.term?.resize(cols, rows) }
    }
  }

  const NEWS = {
    __proto__: null,
    'session-changed'(rest) {
      session = rest.split(' ')[0]
      if (!started) { if (!asked.length) hail(); start() }
      load()
    },
    'session-window-changed'(rest) {
      const [of, w] = rest.split(' ')
      if (of !== session) return
      at = Number(w?.slice(1))
      if (windows.has(at)) changed(); else load()
    },
    'layout-change'(rest) {
      const [id, whole, seen] = rest.split(' '), w = windows.get(Number(id.slice(1))), all = layoutOf(whole), some = layoutOf(seen)
      if (!w || !all || !some) return
      Object.assign(w, { whole: all, seen: some })
      fitPanes(w)
      changed()
    },
    'window-renamed'(rest) { const w = windows.get(Number(rest.split(' ')[0].slice(1))); if (w) { w.name = rest.slice(rest.indexOf(' ') + 1); changed() } },
    'window-pane-changed'(rest) {
      const [id, pane] = rest.split(' ').map((n) => Number(n.slice(1))), w = windows.get(id)
      // The answer to an earlier click must not take the focus from a later one.
      if (!w || (wanted !== null && wanted !== pane)) return
      w.active = pane
      changed()
    },
    'pane-mode-changed'(rest) { const p = panes.get(Number(rest.slice(1))); if (p) p.mode = true },
    // If it is being fetched just now, then once more after that.
    pause(rest) { const p = panes.get(Number(rest.slice(1))); if (p?.ready) fetch(p); else if (p) p.paused = true },
    message: (rest) => say(rest), 'config-error': (rest) => say(rest),
  }
  for (const name of ['window-add', 'window-close', 'unlinked-window-close', 'client-session-changed', 'client-detached']) NEWS[name] = () => load()

  // ---- Panes
  let numbered = false, wanted = null
  const drop = (p) => { panes.delete(p.id); p.term?.close(); p.el.remove(); if (front === p) front = null }
  const openPane = ({ id, cols, rows }) => {
    // `ready` when it has what tmux had, `mode` when tmux may show something else in it, such as its copy mode.
    // `paused` if tmux paused it before it was ready. `asksPastes` if tmux didn't tell whether its program
    // wants pastes marked. The terminal then always marks them, and tmux is asked to paste.
    const p = { id, cols, rows, el: make('div', 'bt-tmux-pane waiting', body), term: null, ready: false, mode: false, paused: false, asksPastes: false, title: '', inside: null }
    panes.set(id, p)
    open(p.el, {
      ...o, cols, rows, autofit: false, onTmux: undefined, onSize: undefined, onFit: undefined, onPainter: undefined, readClipboard: undefined,
      ...Object.fromEntries(FROM_FRONT.map((name) => [name, (...args) => { if (front === p) o[name]?.(...args) }])),
      onTitle(text) { p.title = text; if (front === p) o.onTitle?.(text) },
      onFocus(focused) {
        if (focused && !o.readOnly && windows.get(at)?.active !== id) { wanted = id; tell([`select-pane -Z -t %${id}`], () => { wanted = null }, 'user') }
        o.onFocus?.(focused)
      },
      onFontSize(px) { setOptions({ fontSize: px }); own.setOptions({ fontSize: px }); o.fontSize = px; o.onFontSize?.(px) },
      // tmux itself has answered what programs ask of their terminal.
      onData(bytes, from) { if (from === 'user') typed(p, bytes) },
    }).then((term) => {
      if (panes.get(id) !== p) { term.close(); return }
      p.term = term
      term.resize(p.cols, p.rows)
      fetch(p)
    }, (e) => say(e.message))
    return p
  }
  // Draws what tmux has of a pane. Until then what it prints is left out: it is in there already.
  const fetch = (p) => {
    p.ready = p.paused = false
    // It pauses panes that nobody fetches.
    tell([`refresh-client -A '%${p.id}:continue'`])
    const word = numbered ? '' : secret()
    tell(capture(p.id, numbered, o.history), (answers) => {
      const all = panes.get(p.id) === p && redraw(answers, numbered)
      if (!all) return
      p.term.write(all.text)
      Object.assign(p, { ready: true, mode: all.mode, title: all.title, asksPastes: all.asksPastes })
      if (p.paused) fetch(p)
      changed()
    }, 'terminal', word)
    if (word) tell([`display-message -p '${word}'`])
  }

  // ---- Typing. The keys of tmux that a user knows, after its prefix; those that would open
  // something that can't be seen here are left out.
  const pane = () => windows.get(at)?.active, onPane = (command) => () => act(`${command} -t %${pane()}`)
  const splitRight = onPane('split-window -h'), splitDown = onPane('split-window -v'), zoom = onPane('resize-pane -Z')
  const nextPane = () => act('select-pane -Z -t :.+'), add = () => act('new-window')
  const KEYS = {
    __proto__: null,
    c: add, n: () => act('next-window'), p: () => act('previous-window'), l: () => act('last-window'),
    '%': splitRight, '"': splitDown, z: zoom, o: nextPane, ';': () => act('last-pane -Z'),
    ' ': () => act('next-layout'), '!': () => act(`break-pane -s %${pane()}`), '{': onPane('swap-pane -U'), '}': onPane('swap-pane -D'),
    ',': () => rename(), x: () => openMenu('shut'), '&': () => openMenu('shutWindow'), d: () => detach(),
    A: onPane('select-pane -Z -U'), B: onPane('select-pane -Z -D'), C: onPane('select-pane -Z -R'), D: onPane('select-pane -Z -L'),
  }
  let prefix = '', prefixed = false
  const setPrefixed = (on) => { prefixed = on; bar.classList.toggle('prefixed', on) }
  // 'C-b' as what is typed.
  const prefixOf = (name) => {
    const [, ctrl, key] = name.match(/^(C-)?(Space|[!-~])$/) ?? [], c = key === 'Space' ? ' ' : key
    return !c ? '' : ctrl ? String.fromCharCode(c.toUpperCase().charCodeAt(0) & 31) : c
  }
  // A program can ask for keys to be told apart. Ctrl-B is then ESC [98;5u or ESC [27;5;98~.
  const plainKey = (text) => {
    const [, code, held] = text.replace(/^\x1b\[27;(\d);(\d+)~$/, '\x1b[$2;$1u').match(/^\x1b\[(\d{1,3});([25])u$/) ?? []
    return code ? String.fromCharCode(held === '5' ? code & 31 : code) : text
  }
  const typed = (p, bytes) => {
    const text = bytes.length < 12 ? plainKey(String.fromCharCode(...bytes)) : '', mouse = /^\x1b\[[<M]/.test(text)
    if (prefixed && !mouse) {
      setPrefixed(false)
      const arrow = text.match(/^\x1b[[O]([A-D])$/)?.[1]
      if (text !== prefix) {
        if (/^\d$/.test(text)) act(`select-window -t :${text}`)
        // A-D in KEYS are arrow-key suffixes above, not literal capital letters.
        else if (arrow || !/[A-D]/.test(text)) KEYS[arrow ?? text]?.()
        return
      }
    } else if (prefix && text === prefix) { setPrefixed(true); return }
    // Typing ends such a mode, as it would be typed into that instead.
    if (p.mode) { p.mode = false; tell([`copy-mode -q -t %${p.id}`], null, 'user') }
    if (p.asksPastes && bytes.length > 12 && String.fromCharCode(...bytes.subarray(0, 6)) === '\x1b[200~') {
      for (const command of pasted(p.id, secret(), bytes.subarray(6, -6), PIECE)) tell([command], null, 'user')
      return
    }
    for (let i = 0; i < bytes.length; i += PIECE) {
      const hex = Array.from(bytes.subarray(i, i + PIECE), (b) => b.toString(16).padStart(2, '0')).join(' ')
      tell([`send-keys -H -t %${p.id} ${hex}`], null, 'user')
    }
  }

  // ---- The bar
  const menu = make('div', 'bt-panel bt-tmux-menu', el, { role: 'menu', 'aria-label': words.more })
  const other = life.button(bar, '', nextPane, { name: 'bt-tmux-other', 'aria-label': words.other })
  life.button(bar, '+', add, { name: 'bt-tmux-add', 'aria-label': words.add })
  const more = life.button(bar, '⋯', () => { if (menu.hidden) openMenu(); else closeMenu() }, { 'aria-label': words.more, 'aria-haspopup': 'menu', 'aria-expanded': 'false' })
  menu.hidden = true
  const closeMenu = () => {
    if (menu.hidden) return
    const had = menu.contains(document.activeElement)
    menu.hidden = true
    more.setAttribute('aria-expanded', 'false')
    if (had) front?.term.focus()
  }
  const items = {}
  const item = (name, act, sure = false) => {
    const b = items[name] = life.button(menu, words[name], () => {
      if (sure && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = `${words[name]}: ${words.sure}`; return }
      closeMenu(); act()
    }, { role: 'menuitem' })
  }
  // Opens the menu, by a key with one of its items picked.
  const openMenu = (name) => {
    for (const [k, b] of Object.entries(items)) { b.classList.remove('sure'); b.textContent = words[k] }
    menu.hidden = false
    more.setAttribute('aria-expanded', 'true')
    if (name) { items[name].click(); items[name].focus() } else if (more.matches(':focus-visible')) menu.firstChild.focus()
  }
  const detach = () => {
    leave()
    // A tmux that doesn't answer is gone, or was none. This is how control mode ends.
    leaving.set(() => own.write('\x1b\\'), GONE)
  }
  // Undoes what was only for this screen.
  const giveBack = () => { if (!o.readOnly) for (const w of windows.values()) if (w.ours) unzoom(w) }
  // Who only watches says nothing, but hears nothing more either.
  const leave = () => {
    if (!o.readOnly) { giveBack(); tell(['detach-client'], null, 'user') }
    left = true
  }
  const rename = () => {
    const w = windows.get(at)
    if (!w?.tab || o.readOnly) return
    const input = make('input', 'bt-tmux-name', null, { 'aria-label': words.rename, maxlength: LONGEST_NAME, autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' })
    let open = true
    const done = () => { if (open) { open = false; const had = document.activeElement === input; w.tab.hidden = false; if (had) front?.term.focus(); input.remove() } }
    input.value = w.name
    life.listen(input, 'blur', done)
    life.listen(input, 'keydown', (e) => {
      if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
      e.preventDefault()
      if (e.key === 'Enter' && input.value) act(`rename-window -t @${w.id} -- ${quote(input.value)}`)
      done()
    })
    w.tab.hidden = true
    w.tab.after(input)
    input.focus(); input.select()
  }
  item('right', splitRight); item('down', splitDown); item('zoom', zoom); item('rename', rename)
  item('shut', onPane('kill-pane'), true); item('shutWindow', () => act(`kill-window -t @${at}`), true); item('detach', detach)
  life.listen(el, 'pointerdown', (e) => { if (!menu.contains(e.target) && !more.contains(e.target)) closeMenu() })
  life.listen(menu, 'keydown', (e) => {
    const all = [...menu.children].filter((b) => !b.hidden), by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (e.key === 'Escape') closeMenu(); else if (by) all.at((all.indexOf(document.activeElement) + by) % all.length).focus(); else return
    e.preventDefault()
  })

  // ---- Drawing: once for all that was heard together.
  let due = false, shows = 0, size = '', sizing = false, polite = false
  const changed = () => { if (!due) { due = true; queueMicrotask(() => { due = false; if (!life.closed) draw() }) } }
  const isNarrow = () => el.clientWidth < NARROW || (coarse.matches && el.clientHeight < NARROW)
  const drawTabs = (w) => {
    const list = [...windows.values()]
    for (const v of list) {
      v.tab ??= life.button(null, '', () => act(`select-window -t @${v.id}`), { name: 'bt-tmux-tab' })
      const name = v.name.slice(0, LONGEST_NAME) || `@${v.id}`
      if (v.tab.textContent !== name) v.tab.textContent = v.tab.title = name
      if (v === w) v.tab.setAttribute('aria-current', 'true'); else v.tab.removeAttribute('aria-current')
    }
    const now = [...tabs.children].filter((c) => c.localName === 'button')
    if (list.some((v, i) => v.tab !== now[i])) tabs.append(...list.map((v) => v.tab))
    const { offsetLeft: x, offsetWidth: wide } = w.tab
    if (x < tabs.scrollLeft || x + wide > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = x - 24
  }
  // One command that zooms or not. Its mark and a new list come with it, so that it is never sent twice.
  const mark = (w, commands) => { w.busy = true; tell([...commands, LIST], (all) => { w.busy = false; if (all.at(-1).ok) take(all.at(-1).text) }) }
  const unzoom = (w) => mark(w, [...(zoomed(w) ? [`resize-pane -Z -t @${w.id}`] : []), `set-option -wu -t @${w.id} ${OURS}`])
  // On a narrow screen a pane gets the whole window. Not if somebody else is looking too: it would change for
  // them. Then this screen has no say in the size either, and what doesn't fit is scrolled to.
  const settle = (narrow) => {
    if (o.readOnly) return
    for (const w of windows.values()) {
      const want = narrow && alone && w.whole.panes.length > 1
      if (w.busy) continue
      if (want && !zoomed(w) && w.id === at) mark(w, [`resize-pane -Z -t %${w.active}`, `set-option -w -t @${w.id} ${OURS} 1`])
      else if (w.ours && !want) unzoom(w)
    }
    if (polite !== (narrow && !alone)) { polite = !polite; size = ''; tell([`refresh-client -f ${polite ? 'ignore-size' : "'!ignore-size'"}`]) }
  }
  // Text starts at the paddings, but a line between panes needs half a cell.
  const edges = () => { const { width, height } = own.cell; return { w: width, h: height, x: Math.max(o.paddingX, width / 2), y: Math.max(o.paddingY, height / 2) } }
  const tellSize = () => {
    const { w, h, x, y } = edges(), scrolled = own.element.querySelector('.bt-pane'), bars = scrolled.offsetWidth - scrolled.clientWidth
    const cols = Math.floor((body.clientWidth - bars - 2 * x) / w), rows = Math.floor((body.clientHeight - 2 * y) / h), next = `${cols}x${rows}`
    if (o.readOnly || sizing || next === size || cols < 2 || rows < 1) return
    size = next; sizing = true
    tell([`refresh-client -C ${size}`], () => { sizing = false; changed() })
  }
  const place = (p, { x, y, cols, rows }, single) => {
    const e = edges(), box = single ? '' : `left:${e.x + (x - 0.5) * e.w}px;top:${e.y + (y - 0.5) * e.h}px;width:${(cols + 1) * e.w}px;height:${(rows + 1) * e.h}px`
    if (p.box !== box) p.el.style.cssText = p.box = box
    p.el.classList.toggle('right', !single && x > 0)
    p.el.classList.toggle('below', !single && y > 0)
    const inside = single ? { paddingX: o.paddingX, paddingY: o.paddingY } : { paddingX: e.w / 2, paddingY: e.h / 2 }, now = Object.values(inside).join()
    if (p.term && p.inside !== now) { p.inside = now; p.term.setOptions(inside) }
  }
  const draw = () => {
    const w = windows.get(at), used = new Set([...windows.values()].flatMap((v) => v.whole.panes.map((q) => q.id)))
    for (const p of [...panes.values()]) if (!used.has(p.id)) drop(p)
    if (!w) return
    const narrow = isNarrow(), { panes: seen } = w.seen, active = seen.find((q) => q.id === w.active) ?? seen[0], list = narrow ? [active] : seen
    drawTabs(w)
    settle(narrow)
    tellSize()
    const { panes: whole } = w.whole
    other.hidden = whole.length < 2 || list.length > 1
    other.textContent = `${whole.findIndex((q) => q.id === active.id) + 1}/${whole.length}`
    items.zoom.hidden = whole.length < 2 || (narrow && alone)
    items.zoom.setAttribute('aria-checked', String(zoomed(w)))
    bar.classList.toggle('only', o.readOnly)
    for (const q of list) place(panes.get(q.id) ?? openPane(q), q, list.length === 1)
    // What was there stays until the new one can be seen.
    const next = panes.get(active.id)
    if (!next.ready) return
    for (const q of list) { const p = panes.get(q.id); p.el.classList.remove('waiting'); p.el.hidden = false }
    if (front !== next) {
      const had = document.activeElement, focused = (front ? el : own.element).contains(had) && !had.matches('.bt-tmux-name')
      front = next
      // Before the other one goes: a phone's keyboard stays open only if the focus moves on.
      if (focused) next.term.focus()
      own.element.inert = true
      o.onTitle?.(next.title)
    }
    const shown = new Set(list.map((q) => q.id))
    for (const p of panes.values()) { p.el.hidden = !shown.has(p.id) && !p.el.classList.contains('waiting'); p.el.classList.toggle('quiet', list.length > 1 && p !== next) }
    body.classList.toggle('split', list.length > 1)
    w.shownAt = ++shows
    for (const v of [...windows.values()].sort((a, b) => b.shownAt - a.shownAt).slice(KEPT)) for (const q of v.whole.panes) if (panes.has(q.id)) drop(panes.get(q.id))
  }

  // ---- Starting and ending. The terminal below keeps its place in the page, without any height.
  const dress = () => { applyTheme(el, own.theme); el.style.backgroundImage = own.theme.backdrop ?? ''; el.style.fontFamily = o.fontFamily }
  const start = (joined = false) => {
    started = true
    // Who only watches has no say in the size. And tmux still does what a page before this one, on a phone,
    // may have asked for.
    polite = !!o.readOnly
    tell([`refresh-client -f 'pause-after=${BEHIND}${polite ? ',ignore-size' : joined ? ',!ignore-size' : ''}'`])
    tell(["display-message -p '#{prefix}'"], ([{ ok, text }]) => { if (ok) prefix = prefixOf(text.trim()) })
    // Probe whether this tmux supports numbered capture (`-L -F -N`) instead of checking version strings.
    tell(['capture-pane -p -L -F -N -E 0'], ([{ ok }]) => { numbered = ok })
    Object.assign(own.element.style, { position: 'absolute', height: '0' })
    host.append(el)
  }
  dress()
  joining.set(() => {
    if (started) return
    hail(([{ text }]) => { if (!started) { session = text.trim().split(' ')[1]; start(true); load() } })
    // Any file can say that it is tmux. Meanwhile nothing typed arrives anywhere.
    joining.set(() => { if (!started) own.write('\x1b\\') }, NOBODY)
  }, SOON)
  life.listen(matchMedia('(prefers-color-scheme: dark)'), 'change', dress)
  const sizes = new ResizeObserver(changed)
  sizes.observe(body)
  const setOptions = (more) => {
    const { paddingX, paddingY, autofit, ...rest } = more
    for (const name of [...FROM_FRONT, 'onTitle', 'onFocus', 'onFontSize', 'onData', 'onSize', 'onFit', 'onPainter', 'onTmux', 'readClipboard']) delete rest[name]
    for (const p of panes.values()) p.term?.setOptions(rest)
    dress(); changed()
  }
  return {
    get front() { return front?.term },
    get waiting() { let n = 0; for (const p of panes.values()) n += p.term?.waiting ?? 0; return n },
    hear(e) {
      if (left || (e.kind === 'answer' && !e.asked)) return
      if (!held && e.kind === 'answer' && asked[0]?.word) held = []
      if (held) hold(e); else heard(e)
    },
    setOptions, giveBack,
    usePainter(name) { for (const p of panes.values()) p.term?.usePainter(name) },
    close() {
      const focused = el.contains(document.activeElement)
      life.end(); sizes.disconnect()
      own.element.inert = false
      Object.assign(own.element.style, { position: '', height: '' })
      if (focused) { own.refit(); own.focus() }
      for (const p of [...panes.values()]) drop(p)
      el.remove()
    },
  }
}
