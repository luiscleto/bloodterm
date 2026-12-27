// Builds the scripts and styles in web/ from src/: node build.mjs
// With --check it writes nothing, and fails if web/ is not what src/ gives.
import { build } from 'esbuild'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const { outputFiles } = await build({
  entryPoints: ['terminal.js', 'headless.js', 'preload.js', 'theme.js', 'themes.js', 'react.js', 'tmux.js', 'xterm.js', 'terminal.css', 'tmux.css', 'fonts.css'].map((f) => here(`src/${f}`)),
  outdir: here('web'), bundle: true, minify: true, format: 'esm', target: 'esnext', write: false, logLevel: 'warning',
  // The others fetch the terminal itself instead of holding a second one.
  external: ['./terminal.js', 'react', '*.woff2', 'node:*'],
  banner: { js: '// bloodterm, MIT. Readable in src/ at https://github.com/luiscleto/bloodterm' },
})
const old = outputFiles.filter(({ path, text }) => { try { return readFileSync(path, 'utf8') !== text } catch { return true } })
if (!process.argv.includes('--check')) for (const { path, text } of old) writeFileSync(path, text)
else if (old.length) { console.error(`web/ is out of date, run node build.mjs: ${old.map((f) => f.path.split('/').pop()).join(', ')}`); process.exit(1) }
for (const f of ['bloodterm', 'pattern']) if (!existsSync(here(`web/${f}.wasm`))) { console.error(`web/${f}.wasm is missing, run ./build.sh`); process.exit(1) }
