// The same host with xterm.js (?theirs) or with bloodterm/xterm.js in its place. xterm.mjs builds both.
const which = location.search === '?theirs' ? 'theirs' : 'ours'
if (which === 'theirs') document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'out/theirs.css' }))
// All of it, for what the host doesn't use.
else window.x = await import('/web/xterm.js')
import(`./out/${which}.js`)
