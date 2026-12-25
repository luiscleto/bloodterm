// Keyboards of all kinds, input methods and pastes. They go to a text box nobody sees, which lies
// at the cursor so that a phone keeps it in view and input methods open beside it.
import { ALT, CTRL, held, make } from './dom.js'
import { KEY } from './core.js'

// Something for a phone's Backspace to delete: an empty box reports nothing.
const FILLER = '  '

export function typing(t) {
  const { o, core, layout } = t, { stage, pane } = t.el, mac = /Mac|iP(hone|ad|od)/.test(navigator.platform)
  const composing = make('div', 'bt-composing', stage)
  const box = make('textarea', 'bt-typing', stage, { 'aria-label': o.words.input, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'enter', rows: '1' })
  // `buttons` are Ctrl and Alt from buttons beside the terminal, for the next key.
  let isComposing = false, buttons = 0, menu = false
  composing.hidden = true

  const reset = () => { if (!isComposing) { box.value = FILLER; box.setSelectionRange(FILLER.length, FILLER.length) } }
  const resetSoon = t.timer()
  const hold = (bits) => { if (bits !== buttons) { buttons = bits; o.onModifiers?.(bits) } }
  const typed = () => { t.overlay.active(); layout.follow = true; t.select.clear(); t.flush() }
  const send = (text) => {
    if (!text || o.readOnly) return
    if (buttons && [...text].length === 1) { const k = buttons; hold(0); core.key(text, k) } else core.typed(text)
    typed()
  }
  const press = (name, k = 0, action = KEY.press) => { const took = !o.readOnly && core.key(name, k, action); if (took) typed(); return took }
  const paste = (text) => { if (text && !o.readOnly) { core.paste(text); typed() } }
  // Other keyboards still work without the one on the screen.
  const setKeyboard = () => { box.inputMode = o.touchKeyboard ? '' : 'none' }
  const focus = () => box.focus({ preventScroll: true })

  // The terminal's own keys. Returns whether it was one.
  const shortcut = (e, key) => {
    if (e.metaKey) {
      if (key === 'a') t.select.all()
      else if (mac && key === 'f') t.finder.open()
      else return false
      return true
    }
    if (e.ctrlKey && e.shiftKey) {
      if (key === 'c') { void t.select.copy(); return true }
      if (key === 'f') { t.finder.open(); return true }
      if (key === 'arrowup' || key === 'arrowdown') return t.toPrompt(key === 'arrowdown')
    }
    if (e.shiftKey && (key === 'pageup' || key === 'pagedown') && !core.state().alt) {
      const dir = key === 'pageup' ? -1 : 1
      pane.scrollBy(0, dir * (layout.seen.height - layout.cell.h))
      return true
    }
    return false
  }
  // Plain characters come as text: that way dead keys, layouts and input methods just work. Only a
  // program that wants every key as a key (Kitty's protocol) gets them as keys.
  const comesAsText = (e, k) => {
    if (e.key === 'Dead' || e.key === 'Unidentified' || e.key === 'Process') return true
    if (e.key.length > 1 || core.state().wantsEveryKey) return false
    // On macOS, Option (Alt) composes characters, so let it arrive as text unless Ctrl is also held.
    return !(k & (CTRL | ALT)) || e.getModifierState('AltGraph') || (mac && !(k & CTRL))
  }
  t.listen(box, 'keydown', (e) => {
    // 229 is what a key of an input method says.
    if (e.isComposing || isComposing || e.keyCode === 229) return
    typer.endMenu()
    if (o.onKey?.(e) === false) return
    // What comes as text picks up the modifiers of buttons in send(), so dead keys and input methods still work.
    const key = e.key.toLowerCase(), k = held(e) | (comesAsText(e, held(e)) ? 0 : buttons)
    if (shortcut(e, key)) { e.preventDefault(); return }
    // The browser pastes by itself.
    if (e.metaKey || (e.ctrlKey && e.shiftKey && key === 'v') || comesAsText(e, k)) return
    if (press(e.key, k, e.repeat ? KEY.repeat : KEY.press)) { hold(0); e.preventDefault() }
  })
  t.listen(box, 'keyup', (e) => {
    if (core.state().wantsReleases && !isComposing && !o.readOnly && o.onKey?.(e) !== false && core.key(e.key, held(e), KEY.release)) t.flush()
  })

  const input = (kind, data) => {
    if (kind === 'deleteContentBackward') press('Backspace')
    else if (kind === 'deleteWordBackward') send('\x17')
    else if (kind === 'deleteSoftLineBackward' || kind === 'deleteHardLineBackward') send('\x15')
    else if (kind === 'deleteContentForward') press('Delete')
    else if (kind === 'insertLineBreak' || kind === 'insertParagraph') press('Enter')
    else if (kind === 'insertFromPaste' || kind === 'insertFromDrop') paste(data)
    else if (kind.startsWith('insert') && data) send(data)
  }
  // What can't be stopped here has changed the box by the time of `input`.
  t.listen(box, 'beforeinput', (e) => {
    if (e.isComposing || isComposing || !e.cancelable || /Composition/.test(e.inputType)) return
    e.preventDefault()
    input(e.inputType, e.data ?? e.dataTransfer?.getData('text/plain'))
  })
  t.listen(box, 'input', (e) => {
    if (e.isComposing || isComposing) return
    if (!/Composition/.test(e.inputType ?? '')) input(e.inputType ?? '', e.data)
    reset()
  })
  t.listen(box, 'compositionstart', () => { isComposing = true; composing.textContent = ''; composing.hidden = false; layout.toLatest() })
  t.listen(box, 'compositionupdate', (e) => { composing.textContent = e.data })
  t.listen(box, 'compositionend', (e) => {
    isComposing = false
    composing.hidden = true
    send(e.data)
    // The browser still writes into the box after this event.
    resetSoon.set(reset, 0)
  })
  t.listen(box, 'paste', (e) => { e.preventDefault(); paste(e.clipboardData.getData('text/plain')); typer.endMenu() })
  t.listen(box, 'copy', (e) => { if (!byHand && core.state().hasPick) { e.clipboardData.setData('text/plain', core.picked()); e.preventDefault() } })
  t.listen(box, 'focus blur', (e) => {
    core.focused(e.type === 'focus')
    if (e.type === 'blur') { isComposing = false; composing.hidden = true }
    t.flush()
    o.onFocus?.(e.type === 'focus')
  })

  let byHand = false
  const typer = {
    send, press, paste, focus, hold, setKeyboard,
    get modifiers() { return buttons },
    get focused() { return document.activeElement === box },
    get menu() { return menu },
    // Puts the box at the cursor, as far as that is in view.
    moveTo(x, y) {
      const { seen, cell } = layout
      const left = `${Math.max(0, Math.min(x, seen.width - 4))}px`, top = `${Math.max(0, Math.min(y, seen.height - cell.h))}px`
      for (const el of menu ? [composing] : [composing, box]) { el.style.left = left; el.style.top = top }
    },
    // The browser's own menu can only copy from and paste into a text box, so ours lies under the
    // mouse while the menu is open, with the selection as its text. The same goes for pasting with
    // the middle button.
    openMenu(e) {
      const r = stage.getBoundingClientRect()
      menu = true
      box.classList.add('menu')
      box.style.left = `${e.clientX - r.left - 10}px`; box.style.top = `${e.clientY - r.top - 10}px`
      box.value = core.picked()
      focus()
      box.select()
    },
    endMenu() { if (menu) { menu = false; box.classList.remove('menu'); reset(); t.schedule() } },
    // Without a secure address there is only the old way to copy.
    copyByHand(text) {
      const was = document.activeElement
      box.value = text; box.select()
      // Our own `copy` listener would put the selection in its place.
      byHand = true
      const ok = document.execCommand('copy')
      byHand = false
      reset(); was?.focus?.({ preventScroll: true })
      return ok
    },
  }
  reset(); setKeyboard()
  return typer
}
