// Elements, listeners and timers that end with their terminal.
export const SHIFT = 1, ALT = 2, CTRL = 4
export const held = (e) => (e.shiftKey ? SHIFT : 0) | (e.altKey ? ALT : 0) | (e.ctrlKey ? CTRL : 0)

export const make = (tag, name, parent, attrs = {}) => {
  const el = document.createElement(tag)
  if (name) el.className = name
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  parent?.append(el)
  return el
}

export function lifetime() {
  const stop = new AbortController(), { signal } = stop
  const listen = (to, names, call, more) => { for (const n of names.split(' ')) to.addEventListener(n, call, { signal, ...more }) }
  return {
    listen,
    get closed() { return signal.aborted },
    end: () => stop.abort(),
    // A timer that can be set again: only the last setting counts.
    timer() {
      let id = 0
      const t = {
        get running() { return id !== 0 },
        set(call, ms) { clearTimeout(id); if (!signal.aborted) id = setTimeout(() => { id = 0; call() }, ms) },
        clear() { clearTimeout(id); id = 0 },
      }
      signal.addEventListener('abort', t.clear)
      return t
    },
    // A button that leaves the focus where it is: on a phone the keyboard would close.
    button(parent, text, act, { name = '', ...attrs } = {}) {
      const b = make('button', name, parent, { type: 'button', ...attrs })
      b.textContent = text
      listen(b, 'pointerdown mousedown', (e) => e.preventDefault())
      listen(b, 'click', act)
      return b
    },
  }
}
