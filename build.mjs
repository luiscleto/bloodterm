// Builds the scripts and styles in web/ from src/: node build.mjs
// With --check it writes nothing, and fails if web/ is not what src/ gives.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
for (const f of ['bloodterm', 'pattern']) if (!existsSync(here(`web/${f}.wasm`))) { console.error(`web/${f}.wasm is missing, run ./build.sh`); process.exit(1) }
// The modules as text, for inline.js. esbuild only gets a word in their place: it would choose names by
// what the text holds, and another version of Node may pack the same module into other bytes.
const pack = (text) => text.replace(/packed-(bloodterm|pattern)-here/g, (_, f) => gzipSync(readFileSync(here(`web/${f}.wasm`)), { level: 9 }).toString('base64'))
const packed = { name: 'packed', setup(b) {
  b.onResolve({ filter: /^packed:/ }, ({ path }) => ({ path: path.slice(7), namespace: 'packed' }))
  b.onLoad({ filter: /./, namespace: 'packed' }, ({ path }) => ({ contents: `packed-${path}-here`, loader: 'text' }))
} }
const same = (text) => text.replace(/H4sI[\w+/=]{1000,}/g, (t) => createHash('sha256').update(gunzipSync(Buffer.from(t, 'base64'))).digest('hex'))
const { outputFiles: built } = await build({
  entryPoints: ['terminal.js', 'headless.js', 'preload.js', 'inline.js', 'inline-pattern.js', 'theme.js', 'themes.js', 'react.js', 'tmux.js', 'xterm.js', 'terminal.css', 'tmux.css', 'fonts.css'].map((f) => here(`src/${f}`)),
  outdir: here('web'), bundle: true, minify: true, format: 'esm', target: 'esnext', write: false, logLevel: 'warning',
  // The others fetch the terminal itself instead of holding a second one.
  plugins: [packed], external: ['./terminal.js', './inline-pattern.js', 'react', '*.woff2', 'node:*'],
  banner: { js: '// bloodterm, MIT. Readable in src/ at https://github.com/luiscleto/bloodterm' },
})
const outputFiles = built.map(({ path, text }) => ({ path, text: pack(text) }))
const old = outputFiles.filter(({ path, text }) => { try { return same(readFileSync(path, 'utf8')) !== same(text) } catch { return true } })
if (!process.argv.includes('--check')) for (const { path, text } of old) writeFileSync(path, text)
else if (old.length) { console.error(`web/ is out of date, run node build.mjs: ${old.map((f) => f.path.split('/').pop()).join(', ')}`); process.exit(1) }
