// Keyboards of all kinds, input methods and pastes. They go to a text box nobody sees, which lies
// at the cursor so that a phone keeps it in view and input methods open beside it.
import { ALT, CTRL, held, make } from './dom.js'
import { KEY } from './core.js'

// Something for a phone's Backspace to delete: an empty box reports nothing.
const FILLER = '  '
// The box forgets a line that got longer than this, at a space.
const LONGEST = 500
const graphemes = new Intl.Segmenter()
// These alone change nothing.
const HOLDS = /^(Shift|Control|Alt|AltGraph|Meta|CapsLock|Fn)$/

export function typing(t) {
  const { o, core, layout } = t, { frame, stage, pane } = t.el, mac = /Mac|iP(hone|ad|od)/.test(navigator.platform), android = /Android/.test(navigator.userAgent)
  const composing = make('div', 'bt-composing', stage)
  const box = make('textarea', 'bt-typing', stage, { 'aria-label': o.words.input, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'enter', rows: '1' })
  // `buttons` are Ctrl and Alt from buttons beside the terminal, for the next key.
  // `kept` while a key is down that the host kept: what the browser makes of it isn't typed either.
  let isComposing = false, buttons = 0, menu = false, kept = false
  composing.hidden = true

  // The box keeps what was typed since the last key that moved elsewhere, because a phone's keyboard
  // goes back to it: a tapped suggestion replaces the last word. `known` is the part that was sent.
  let known = FILLER
  const reset = () => { if (!isComposing) { box.value = known = FILLER; box.setSelectionRange(known.length, known.length) } }
  const takeSoon = t.timer()
  const hold = (bits) => { if (bits !== buttons) { buttons = bits; o.onModifiers?.(bits) } }
  const typed = () => { t.overlay.active(); layout.follow = true; t.select.clear(); t.flush('user') }
  const send = (text) => {
    if (!text || o.readOnly) return
    if (buttons && [...text].length === 1) { const k = buttons; hold(0); core.key(text, k); reset() } else core.typed(text)
    typed()
  }
  const strike = (name, k, action) => { const took = !o.readOnly && core.key(name, k, action); if (took) typed(); return took }
  // Sends how the box differs from what is known: first Backspaces, then text.
  const take = () => {
    const now = box.value
    let same = 0
    while (same < known.length && known[same] === now[same]) same++
    // Not through the middle of a character that takes two units.
    if (same && /[\ud800-\udbff]/.test(known[same - 1])) same--
    const gone = [...graphemes.segment(known.slice(same))].length, more = now.slice(same)
    known = now
    for (let i = 0; i < gone; i++) strike('Backspace', 0, KEY.press)
    send(more)
    if (o.readOnly || same < FILLER.length || (known.length > LONGEST && known.endsWith(' '))) reset()
  }
  // Before anything else than typing: what is being composed counts as typed, and the box starts anew.
  const finish = () => { if (isComposing) { isComposing = false; composing.hidden = true; take() } reset() }
  const press = (name, k = 0, action = KEY.press) => { if (!HOLDS.test(name)) finish(); return strike(name, k, action) }
  const paste = (text) => { finish(); if (text && !o.readOnly) { core.paste(text); typed() } }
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
    if (core.state().wantsEveryKey) return false
    // It changes the box, so the box has to see it.
    if (e.key === 'Backspace') return !k && !buttons
    if (e.key.length > 1) return false
    // On macOS, Option (Alt) composes characters, so let it arrive as text unless Ctrl is also held.
    return !(k & (CTRL | ALT)) || e.getModifierState('AltGraph') || (mac && !(k & CTRL))
  }
  t.listen(box, 'keydown', (e) => {
    kept = false
    // 229 is what a key of an input method says.
    if (e.isComposing || isComposing || e.keyCode === 229) return
    typer.endMenu()
    if (o.onKey?.(e) === false) { kept = true; return }
    // What comes as text picks up the modifiers of buttons in send(), so dead keys and input methods still work.
    const key = e.key.toLowerCase(), k = held(e) | (comesAsText(e, held(e)) ? 0 : buttons)
    if (shortcut(e, key)) { e.preventDefault(); return }
    // The browser pastes by itself.
    if (e.metaKey || (e.ctrlKey && e.shiftKey && key === 'v') || comesAsText(e, k)) return
    if (press(e.key, k, e.repeat ? KEY.repeat : KEY.press)) { hold(0); e.preventDefault() }
  })
  t.listen(box, 'keyup', (e) => {
    kept = false
    if (core.state().wantsReleases && !isComposing && !o.readOnly && o.onKey?.(e) !== false && core.key(e.key, held(e), KEY.release)) t.flush('user')
  })

  // What isn't text for the box. Returns whether it was that.
  const special = (kind, data) => {
    if (kind === 'deleteWordBackward') { finish(); send('\x17') }
    else if (kind === 'deleteSoftLineBackward' || kind === 'deleteHardLineBackward') { finish(); send('\x15') }
    else if (kind === 'deleteContentForward') press('Delete')
    else if (kind === 'insertLineBreak' || kind === 'insertParagraph') press('Enter')
    else if (kind === 'insertFromPaste' || kind === 'insertFromDrop') paste(data)
    else return false
    return true
  }
  t.listen(box, 'beforeinput', (e) => {
    if (e.isComposing || isComposing || !e.cancelable) return
    // A paste is no key's text: a host may keep Ctrl+V so that the browser pastes.
    if (kept && !/^insertFrom/.test(e.inputType)) { e.preventDefault(); return }
    if (special(e.inputType, e.dataTransfer?.getData('text/plain') ?? e.data)) e.preventDefault()
  })
  // Android's keyboards compose every word. A program like Vim needs each letter at once, so there
  // letters are sent while the word is composed, and corrected if the keyboard changes its mind.
  // With Ctrl or Alt held by a button, a letter counts at once from any keyboard.
  t.listen(box, 'input', () => { if (isComposing && buttons) finish(); else if (!isComposing || android) take() })
  t.listen(box, 'compositionstart', () => { isComposing = true; composing.textContent = ''; composing.hidden = android; layout.toLatest() })
  t.listen(box, 'compositionupdate', (e) => { composing.textContent = e.data })
  t.listen(box, 'compositionend', () => {
    isComposing = false
    composing.hidden = true
    take()
    // Some browsers write into the box only after this event.
    takeSoon.set(() => { if (!isComposing) take() }, 0)
  })
  t.listen(box, 'paste', (e) => { e.preventDefault(); paste(e.clipboardData.getData('text/plain')); typer.endMenu() })
  t.listen(box, 'copy', (e) => { if (!byHand && core.state().hasPick) { e.clipboardData.setData('text/plain', core.picked()); e.preventDefault() } })
  // While a finger is held down, Chrome takes the focus away for a menu, and the phone's keyboard would
  // close. The box takes it back, and nobody hears of it.
  let touched = false, keeping = false
  t.listen(frame, 'pointerdown', (e) => { touched = e.pointerType === 'touch' })
  t.listen(window, 'pointerup pointercancel touchend touchcancel', () => { touched = false })
  t.listen(box, 'focus blur', (e) => {
    if (keeping) return
    if (e.type === 'blur' && touched && document.activeElement !== box) {
      keeping = true
      focus()
      keeping = false
      if (document.activeElement === box) return
    }
    core.focused(e.type === 'focus')
    if (e.type === 'focus') t.overlay.active()
    // A key that the page kept to move the focus ends elsewhere.
    kept = false
    if (e.type === 'blur') { isComposing = false; composing.hidden = true; if (!menu) reset() }
    t.flush()
    o.onFocus?.(e.type === 'focus')
  })

  let byHand = false
  const typer = {
    press, paste, focus, setKeyboard,
    send(text) { finish(); send(text) },
    hold(bits) { if (bits) finish(); hold(bits) },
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
