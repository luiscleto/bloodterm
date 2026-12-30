// What a search looks for in the core's pieces of text. A matcher takes a piece with `begin`; `more`
// then adds matches to a list, three numbers for each: its line, and where it begins and ends in it,
// `byByte` or by character. `more` returns whether that was all of the piece.
import { load, memoryOf, served } from './core.js'

const encoder = new TextEncoder(), decoder = new TextDecoder()
// What whole words are made of.
const LETTER = '[\\p{L}\\p{N}_]'

// The browser finds plain text well. Its own patterns can take forever on some lines, so those have a
// module that takes time only in proportion to a line's length.
export function plain(text, { matchCase, wholeWord }) {
  const quoted = text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  const look = new RegExp(wholeWord ? `(?<!${LETTER}(?=${LETTER}))${quoted}(?!(?<=${LETTER})${LETTER})` : quoted, matchCase ? 'gu' : 'giu')
  let lines
  return {
    byByte: false,
    begin(piece) { lines = decoder.decode(piece).split('\n') },
    more(hits) { lines.forEach((line, i) => { for (const m of line.matchAll(look)) hits.push(i, m.index, m.index + m[0].length) }); return true },
    end() {},
  }
}

// ---- Patterns: the functions of pattern/pattern.blood. All terminals of a page share the module, which
// is loaded with the first pattern. Whoever changes one side raises INTERFACE on both.
const INTERFACE = 1
const FIND_CASE = 1, FIND_WORD = 2
// Room for so many matches of one call.
const ROOM = 4096

const open = async (url) => {
  const e = (await WebAssembly.instantiate(await load(url, 'pattern'), {})).exports
  if (e.pt_interface?.() !== INTERFACE) throw new Error('pattern.wasm is from another version than these scripts')
  e.__wasm_call_ctors?.()
  const memory = memoryOf(e)
  return { e, memory, text: memory.buffer(), out: memory.room(ROOM * 12) }
}
const beside = () => served(new URL('./pattern.wasm', import.meta.url))
// Where the host serves bloodterm.wasm itself, this one should lie beside it.
const loadWasm = async (wasm) => {
  if (wasm) try { return await open(new URL('pattern.wasm', new URL(wasm, document.baseURI)).href) } catch { /* A bundler can have renamed it. */ }
  return open(beside())
}

let engine = null, loading = null
export const patterns = {
  get ready() { return !!engine },
  // `wasm` is the host's address of bloodterm.wasm. After a failure the next call tries again.
  load: (wasm) => loading ??= loadWasm(wasm).then((x) => { engine = x }).catch((e) => { loading = null; throw e }),
  // After an error inside it. The next call to `load` makes a new one.
  forget() { engine = loading = null },
  // A matcher, or why there is none.
  matcher(pattern, { matchCase, wholeWord }) {
    const { e, memory, text, out } = engine
    const give = (b) => { const at = text.atLeast(b.length); memory.bytes(at, b.length).set(b); return b.length }
    const n = give(encoder.encode(pattern)), h = e.pt_open(text.at, n, (matchCase ? FIND_CASE : 0) | (wholeWord ? FIND_WORD : 0))
    if (!h) try { new RegExp(pattern, 'u'); return 'unsupported' } catch { return 'incomplete' }
    let piece
    return {
      byByte: true,
      begin(b) { piece = b.slice() },
      more(hits) {
        // Another terminal can have used the buffer since.
        const size = give(piece), n = e.pt_find(h, text.at, size, out, ROOM * 3) >>> 0
        for (const v of memory.numbers(out, (n >> 1) * 3)) hits.push(v)
        return n % 2 === 1
      },
      // Another terminal's search can have crashed the module, which then takes no more calls.
      end() { try { e.pt_close(h) } catch { /* It is gone with its memory. */ } },
    }
  },
}
