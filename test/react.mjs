// bloodterm/react.js in a page, in React's strict mode.
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { sleep } from './browser.mjs'
export default async ({ open, ok, draw }) => {
  const { Terminal } = await import('../web/react.js'), html = renderToString(createElement(Terminal, { className: 'mine', style: { height: 9 }, onData() {} }))
  ok('a server renders its place', html === '<div class="mine" style="height:9px"></div>', html)
  const here = (path) => fileURLToPath(new URL(path, import.meta.url))
  await build({ entryPoints: [here('react-page.js')], outfile: here('out/react-page.js'), bundle: true, format: 'esm', target: 'esnext', define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error' })
  const p = await open('/test/react.html', { width: 800, height: 600 }), { run, soon } = p
  p.expects = /none\.wasm|404|can't change|compileStreaming|Boundary/
  const is = async (what, code, want) => { const got = await run(code); ok(what, JSON.stringify(got) === JSON.stringify(want), got) }

  await run(`render({ painter: '${draw}', fontSize: 14, onSize: () => { window.place = document.querySelector('.mine'); render() } })`); await soon(`window.place && !place.isConnected && !place.childElementCount`); await sleep(100)
  await is('unmounted while it opens, it is closed', `return [opened, place.isConnected, place.childElementCount, ref.current]`, [[], false, 0, null])

  await run(`window.heard = []; window.props = { painter: '${draw}', fontSize: 14, theme: { base: '#102030' }, onData: () => heard.push('old') }; render(props)`)
  ok('it opens', await soon('opened.length'))
  await is('once, with the ref set and the options used', `window.term = ref.current; return [opened, document.querySelectorAll('.mine > .bt').length, term.painter, term.theme.base]`, [[true], 1, draw, 0x102030])
  await run(`window.sets = []; const set = term.setOptions; term.setOptions = (o) => { sets.push(Object.keys(o)); set(o) }
    render({ ...props, theme: { base: '#102030' }, onData: (b) => heard.push(b.length) })`); await sleep(100); await run(`term.type('abc')`)
  await is('new handlers and equal themes change nothing, and the newest handler hears', 'return [sets, heard]', [[], [3]])
  const cols = await run('return term.size.cols')
  await run('render({ ...props, fontSize: 28 })')
  ok('a changed option reaches the terminal', await soon(`term.size.cols < ${cols} * 0.6`))
  await run('render({ ...props, fontSize: undefined, theme: undefined })')
  ok('one that is gone is the default again', await soon(`term.size.cols === ${cols} && term.theme.base !== 0x102030`), await run('return [term.size, term.theme.base]'))
  await run('render({ ...props, history: 5 })')
  await sleep(100); await p.collect?.()
  ok('one that is fixed is refused aloud', await run('return ref.current === term') && p.logs.some((l) => /history can't change/.test(l)), p.logs)
  await run(`render({ ...props, history: 5, key: 'b' })`)
  ok('another key opens a new terminal', await soon(`opened.length === 2 && ref.current !== term && document.querySelectorAll('.bt').length === 1`))
  await run(`render({ ...props, wasm: '/web/none.wasm', key: 'c' })`)
  ok('a failure reaches the error boundary', await soon(`!document.querySelector('.mine') && document.getElementById('a').textContent`))
}
