// Renders the diagrams beside this file with Pele (pele.run, MIT), on this computer:
//   npm install --prefix FOLDER pele && node docs/render.mjs FOLDER
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const { render } = await import(pathToFileURL(resolve(process.argv[2], 'node_modules/pele/dist/pele.js')))
const here = import.meta.dirname, font = (n) => readFileSync(join(here, `openmono-${n}-ascii.woff2`)).toString('base64')
// The diagrams' own copies of the font have only the characters of a keyboard: 6 KB, not 30.
// Every character of Open Mono is as wide as the others: 0.6 of its size.
const measurer = { width: (text, size) => [...text].length * size * 0.6 }
const pad = 28
for (const f of readdirSync(here).filter((f) => f.endsWith('.mmd'))) {
  const { svg, width, height } = render(readFileSync(join(here, f), 'utf8'), { fontFamily: "'Open Mono', monospace", fontFamilyMono: "'Open Mono', monospace", fontSize: 14, autoDirection: false, measurer })
  const w = Math.ceil(width) + 2 * pad, h = Math.ceil(height) + 2 * pad
  writeFileSync(join(here, f.replace('.mmd', '.svg')), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<style>
@font-face { font-family: "Open Mono"; src: url(data:font/woff2;base64,${font('regular')}) }
@font-face { font-family: "Open Mono"; font-weight: 700; src: url(data:font/woff2;base64,${font('bold')}) }
.pele { --pele-bg: #0d0b0b; --pele-fg: #edece7; --pele-muted: #9a9791; --pele-line: #a5283b; --pele-surface: #1a1314; --pele-surface-alt: #120e0f; --pele-border: #4a2229; --pele-accent: #dc1f3a; --pele-radius: 7px; --pele-font: "Open Mono", monospace; --pele-font-mono: "Open Mono", monospace }
.pele .accent > :first-child, .pele .pele-node[data-id=core] > :first-child { fill: #6b1020; stroke: #ff4057 }
</style>
<defs><radialGradient id="glow" cx="1" cy="0" r="1.1"><stop stop-color="#dc1f3a" stop-opacity=".2"/><stop offset=".65" stop-color="#dc1f3a" stop-opacity="0"/></radialGradient></defs>
<rect width="${w}" height="${h}" rx="14" fill="#0a0909"/><rect width="${w}" height="${h}" rx="14" fill="url(#glow)"/>
${svg.replace('<svg ', `<svg x="${pad}" y="${pad}" `).replace('max-width:100%;height:auto;', '')}
</svg>
`)
  console.log(f, w, h)
}
