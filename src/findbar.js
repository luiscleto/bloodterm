// The search bar.
import { MOST_FOUND } from './core.js'
import { make } from './dom.js'

export function findBar(t, finder) {
  const { o } = t
  const bar = make('div', 'bt-panel bt-find', t.el.frame, { role: 'search', 'aria-label': o.words.find })
  const box = make('input', '', bar, { type: 'text', placeholder: o.words.find, 'aria-label': o.words.find, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' })
  const count = make('output', '', bar), how = { matchCase: false, wholeWord: false, pattern: false }
  bar.hidden = true

  const again = () => { finder.find(box.value, how) }
  const button = (text, word, act, more) => t.button(bar, text, act, { 'aria-label': word, title: word, ...more })
  const toggle = (text, word, key, name) => { const b = button(text, word, () => { how[key] = !how[key]; b.setAttribute('aria-pressed', String(how[key])); again() }, { 'aria-pressed': 'false', name }) }
  const close = () => {
    if (bar.hidden) return
    bar.hidden = true
    finder.clear()
    // On a phone this would open the keyboard.
    if (!matchMedia('(pointer: coarse)').matches) t.typing.focus()
  }
  toggle('Aa', o.words.matchCase, 'matchCase', '')
  toggle('ab', o.words.wholeWord, 'wholeWord', 'word')
  toggle('.*', o.words.pattern, 'pattern', '')
  button('↑', o.words.above, () => finder.step(-1), { name: 'above' })
  button('↓', o.words.below, () => finder.step(1))
  button('✕', o.words.close, close, { name: 'close' })
  t.listen(box, 'input', again)
  t.listen(box, 'keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') finder.step(e.shiftKey ? 1 : -1); else if (e.key === 'Escape') close(); else return
    e.preventDefault()
  })
  return {
    close,
    open(text) { bar.hidden = false; if (text) box.value = text; box.focus({ preventScroll: true }); box.select(); again() },
    tell(r) {
      if (!box.value) count.value = ''
      else if (r.count) count.value = `${r.index + 1}/${r.count}${r.searching || r.count >= MOST_FOUND ? '+' : ''}`
      else if (r.searching) count.value = '…'
      else count.value = r.wrong ? o.words[{ incomplete: 'noPattern', unsupported: 'otherPattern', failed: 'noPatterns' }[r.why]] : o.words.none
      bar.classList.toggle('none', !!box.value && !r.count && !r.searching)
    },
  }
}
