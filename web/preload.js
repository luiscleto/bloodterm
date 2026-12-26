// Fetches all that a terminal needs, before one is opened. Otherwise the browser finds the scripts
// one after another, each time after a trip to the server. For pages that serve this folder as it is.
const SCRIPTS = ['terminal', 'core', 'dom', 'find', 'findbar', 'gpu', 'layout', 'links', 'mouse', 'options', 'overlay', 'pictures', 'pinch', 'program', 'reader', 'rows', 'select', 'theme', 'touch', 'trail', 'typing']

let done
// `wasm` is the address of the module, as in the options.
export const preload = ({ wasm = new URL('./bloodterm.wasm', import.meta.url) } = {}) => done ??= (async () => {
  for (const name of SCRIPTS) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href: new URL(`./${name}.js`, import.meta.url).href }))
  const { load } = await import('./core.js')
  await Promise.all([load(wasm), import('./terminal.js')])
})().then(() => {}, (e) => { done = undefined; throw e })
