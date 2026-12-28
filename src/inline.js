// For pages that can't serve bloodterm.wasm, as in some plugins, or that are one single file: a script that
// holds the module. It is imported beside terminal.js: import 'bloodterm/inline.js'
import core from 'packed:bloodterm'
import { modules } from './core.js'

const unpack = async (text) => {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
  return WebAssembly.compile(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
modules.set('inline bloodterm', () => unpack(core))
modules.set('inline pattern', async () => unpack((await import('./inline-pattern.js')).default))
