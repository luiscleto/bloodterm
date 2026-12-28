// Makes the page for ttyd, one file with everything in it: node examples/ttyd/build.mjs [where]
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const { outputFiles } = await build({
  entryPoints: [here('page.js'), here('page.css')], outdir: here('.'), bundle: true, minify: true, format: 'esm', target: 'esnext', write: false, logLevel: 'warning', loader: { '.woff2': 'dataurl' }, legalComments: 'none',
})
const made = (end) => outputFiles.find(({ path }) => path.endsWith(end)).text
const { version } = JSON.parse(readFileSync(here('../../package.json'), 'utf8'))
// Nothing in the script may end it early.
const parts = { styles: made('.css'), script: made('.js').replaceAll('</script', '<\\/script') }
const page = readFileSync(here('page.html'), 'utf8').replace(/\/\* (\w+) \*\//g, (_, name) => parts[name])
  .replace('<html lang="en">', `<html lang="en">\n<!-- bloodterm ${version} for ttyd, MIT. https://github.com/luiscleto/bloodterm -->`)
  // The file goes around on its own, so what it contains by others is named in it.
  .trimEnd() + `\n<!--\n${['LICENSE', 'NOTICE.md', 'web/fonts/OpenMono-OFL.txt'].map((f) => readFileSync(here(`../../${f}`), 'utf8')).join('\n\n').replace(/--+!?>/g, '')}\n-->\n`
const to = process.argv[2] ?? here('ttyd.html')
writeFileSync(to, page)
console.log(`${to}: ${Math.round(page.length / 1000)} KB`)
