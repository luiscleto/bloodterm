// Fetches all that a terminal needs, before one is opened. Otherwise the browser asks for the module
// only once it has the script, after another trip to the server.
import { load } from './core.js'

let done
// `wasm` is the address of the module, as in the options.
export const preload = ({ wasm = new URL('./bloodterm.wasm', import.meta.url) } = {}) => done ??=
  Promise.all([load(wasm), import('./terminal.js')]).then(() => {}, (e) => { done = undefined; throw e })
