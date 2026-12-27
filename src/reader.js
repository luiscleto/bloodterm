// For screen readers: the rows in view as plain text, where they are seen, and new output aloud.
import { make } from './dom.js'

// Rows in view are brought up to date at most this often, in ms.
const REFRESH = 250
// New rows are said when output rests this long, and at least this often while it doesn't.
const PAUSE = 300, AT_LEAST = 1500

export function reader(t) {
  const { o, core, layout } = t
  const box = make('div', 'bt-mirror', t.el.content, { role: 'list', 'aria-label': o.words.output }), live = make('div', 'bt-said', t.el.frame, { 'aria-live': 'polite' })
  const refresh = t.timer(), speaking = t.timer(), rows = []
  // Since when there has been something to say.
  let since = 0

  const update = () => {
    const s = core.state(), { top, count: most } = layout.range(), count = Math.max(0, Math.min(most, layout.end(s) - top))
    while (rows.length < count) rows.push(make('div', 'bt-row', box, { role: 'listitem' }))
    while (rows.length > count) rows.pop().remove()
    rows.forEach((el, i) => {
      const text = core.line(top + i), y = `${layout.at(top + i, 0).y}px`
      if (el.textContent !== text) el.textContent = text
      if (el.style.top !== y) el.style.top = y
    })
  }
  const say = () => {
    since = 0
    const text = core.news(o.words.more)
    if (text.trim()) live.textContent = text
  }
  return {
    drawn() { if (!refresh.running) refresh.set(update, REFRESH) },
    wrote() {
      since ||= performance.now()
      const left = since + AT_LEAST - performance.now()
      // Once it is due, more output doesn't put it off.
      if (left > 0 || !speaking.running) speaking.set(say, Math.max(0, Math.min(left, PAUSE)))
    },
  }
}
