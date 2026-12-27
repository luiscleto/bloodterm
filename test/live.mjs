// A real shell behind the page, and who can't reach it.
import { readdirSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { CTRL, sleep } from './browser.mjs'
export default async ({ open, ok, live, base }) => {
  const { port, host: home } = new URL(base), folders = () => readdirSync(tmpdir()).filter((f) => f.startsWith('bloodterm-'))
  const ask = (path, host = home) => new Promise((r) => request({ port, host: '127.0.0.1', path, headers: { host } }, (res) => { r(res.statusCode); res.destroy() }).on('error', () => r(0)).end())
  ok('without the key there is no shell', await ask('/shell?key=x&cols=80&rows=24') === 403 && await ask('/shell?cols=80&rows=24') === 403)
  ok('another name for this computer gets nothing', await ask('/', 'evil.example') === 403)
  ok('files outside the demo stay private', await ask('/demo/../.git/config') === 404 && await ask('/build.sh') === 404 && await ask('/demo/%2e%2e/workspace.blood') === 404)
  ok("broken requests don't end the server", await ask('//') === 400 && await ask(`/shell?key=${'%C3%A9'.repeat(32)}`) === 403 && await ask('/') === 200)
  const had = folders(), p = await open(live.slice(base.length - 1), { width: 1000, height: 600 }), size = () => run('return `${term.size.rows} ${term.size.cols}`'), { run } = p
  ok('the shell answers', await p.shows('demo'))
  const enter = async (t) => { await p.type(t); await p.key('Enter') }
  await run('term.focus()'); await enter('echo $((6*7)) 日本 && stty size')
  ok('typing works, with the right size', await p.shows('42 日本') && await p.shows(await size()), await p.text())
  await enter('sleep 60'); await sleep(150); await p.key('c', CTRL)
  ok('Ctrl+C stops a program', await p.shows('^C'))
  await p.cmd('Emulation.setDeviceMetricsOverride', { width: 760, height: 500, deviceScaleFactor: 1, mobile: false }); await p.soon('term.size.cols < 95')
  // The page may take its last size a moment later than the first new one.
  let told = false
  for (let i = 0; i < 4 && !told; i++) { await enter('clear; stty size'); await sleep(400); told = (await p.text()).includes(await size()) }
  ok('a new size reaches the shell', told, await p.text())
  await p.cmd('Page.navigate', { url: 'about:blank' })
  let more
  for (let i = 0; i < 60 && (more = folders().filter((f) => !had.includes(f))).length; i++) await sleep(50)
  ok('its folder is gone when the page is', !more.length, more)
}
