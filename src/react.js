'use client'
// <Terminal> for React 18 and 19. Its props are the options of openTerminal; react.d.ts describes the rest.
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { openTerminal } from './terminal.js'
import { FIXED } from './options.js'

// Themes and lists are often written anew at every render, so what is in them counts. Of a function
// it only counts that there is one: the terminal calls the newest by itself.
const same = (a, b) => Object.is(a, b) || typeof a === 'function' && typeof b === 'function' ||
  !!a && !!b && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b)

export const Terminal = forwardRef(function Terminal({ className, style, onReady, ...options }, ref) {
  const place = useRef(null), newest = useRef(null), used = useRef(null), [term, setTerm] = useState(null)
  const calling = (key, value) => typeof value === 'function' ? (...args) => newest.current?.[key]?.(...args) : value

  useEffect(() => {
    newest.current = options
    if (!term) return
    const was = used.current, changed = {}
    used.current = options
    for (const k of new Set([...Object.keys(was), ...Object.keys(options)])) {
      if (same(was[k], options[k])) continue
      if (FIXED.includes(k)) console.warn(`bloodterm: ${k} can't change once the terminal is open. Give <Terminal> another key to open a new one.`)
      else changed[k] = calling(k, options[k])
    }
    if (Object.keys(changed).length) term.setOptions(changed)
  })
  useEffect(() => {
    let gone = false, opened
    const open = async () => {
      // StrictMode mounts, unmounts and mounts again at once. Only the last opens a terminal.
      await null
      if (gone) return
      const given = used.current = newest.current
      opened = await openTerminal(place.current, Object.fromEntries(Object.entries(given).map(([k, v]) => [k, calling(k, v)])))
      if (gone) opened.close(); else setTerm(opened)
    }
    // An error goes to the nearest error boundary, as those of a render do.
    open().catch((e) => { if (!gone) setTerm(() => { throw e }) })
    return () => { gone = true; newest.current = null; opened?.close(); setTerm(null) }
  }, [])
  useImperativeHandle(ref, () => term, [term])
  useEffect(() => { if (term) onReady?.(term) }, [term])
  return createElement('div', { ref: place, className, style })
})
