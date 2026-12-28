// Draws with WebGPU: one rectangle per visible cell, in one call. A canvas lies behind the element
// that scrolls and is redrawn at every new scroll position. Rows live in a ring on the graphics
// card, so scrolling only sends the rows that came into view.
import { BLINK, CELL, JOINING, RIGHT_TO_LEFT } from './core.js'
import { make } from './dom.js'

// How far a character may stick out of its cell on either side, in cells. The texture has room for that.
const SPILL = 0.25
// `lines` in the shader has the bits of core.js.
const SHADER = `
struct U { size: vec2f, cell: vec2f, origin: vec2f, cols: u32, first: u32, slots: u32, wide: u32, ground: u32, picked: u32,
  from_: vec2i, to_: vec2i, pick: vec4f, line: f32, baseline: f32, round: f32, through: f32, hides: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> cells: array<u32>;
@group(0) @binding(2) var atlas: texture_2d<f32>;
struct V { @builtin(position) at: vec4f, @location(0) px: vec2f, @location(1) @interpolate(flat) i: u32, @location(2) @interpolate(flat) flags: u32, @location(3) @interpolate(flat) col: u32 }

// How far a character may stick out of its cell on either side, as slanted ones do. See SPILL.
fn spill() -> f32 { return ceil(u.cell.x * ${SPILL}); }

@vertex fn vs(@builtin(vertex_index) k: u32, @builtin(instance_index) n: u32) -> V {
  let col = n % u.cols; let row = n / u.cols;
  let corner = vec2f(f32(k & 1u), f32(k >> 1u));
  // The first and the last cell of a row are wider, for what sticks out of their characters.
  let more = select(0.0, -spill(), col == 0u && corner.x == 0.0) + select(0.0, spill(), col + 1u == u.cols && corner.x == 1.0);
  let px = corner * u.cell + vec2f(more, 0);
  let at = u.origin + vec2f(f32(col), f32(row)) * u.cell + px;
  var o: V;
  o.at = vec4f(at / u.size * vec2f(2, -2) + vec2f(-1, 1), 0, 1);
  o.px = px; o.col = col;
  o.i = (((u.first + row) % u.slots) * u.cols + col) * ${CELL}u;
  // Bit 1: selected; bits 2, 4, 8, 16: round top-left, top-right, bottom-left, bottom-right corners.
  let c = i32(col); let p = i32(row);
  if (picked(c, p)) {
    let l = picked(c - 1, p); let r = picked(c + 1, p); let a = picked(c, p - 1); let b = picked(c, p + 1);
    o.flags = 1u | select(0u, 2u, !l && !a) | select(0u, 4u, !r && !a) | select(0u, 8u, !l && !b) | select(0u, 16u, !r && !b);
  }
  return o;
}
// Rows count from the first in view.
fn picked(col: i32, row: i32) -> bool {
  if (u.picked == 0u || col < 0 || col >= i32(u.cols)) { return false; }
  let f = u.from_; let t = u.to_;
  if (row < f.y || row > t.y) { return false; }
  // A rectangle, or everything from the first cell to the last.
  if (u.picked == 2u) { return col >= min(f.x, t.x) && col <= max(f.x, t.x); }
  return (row > f.y || col >= f.x) && (row < t.y || col <= t.x);
}
fn rgb(c: u32) -> vec3f { return vec3f(f32((c >> 16u) & 255u), f32((c >> 8u) & 255u), f32(c & 255u)) / 255.0; }

// Whether cell i has text that blinks and is hidden just now.
fn gone(i: u32) -> bool { return u.hides == 1u && (cells[i + 3u] & ${BLINK}u) != 0u; }

// Lays the character of cell i over a colour. x counts from that cell's left edge.
fn inked(under: vec4f, i: u32, x: f32, y: f32) -> vec4f {
  let glyph = cells[i];
  if (glyph == 0u || gone(i)) { return under; }
  let slot = vec2i(i32(glyph % u.wide), i32(glyph / u.wide)); let size = vec2i(vec2f(u.cell.x + 2.0 * spill(), u.cell.y));
  let t = textureLoad(atlas, slot * size + clamp(vec2i(floor(vec2f(x + spill(), y))), vec2i(0), size - 1), 0);
  // Coloured pictures are kept with their colours, letters as white.
  let own = t.a > 0.0 && (abs(t.r - t.g) > 0.02 || abs(t.g - t.b) > 0.02 || t.r < 0.98);
  return mix(under, vec4f(select(rgb(cells[i + 1u]), t.rgb, own), 1), t.a);
}

@fragment fn fs(v: V) -> @location(0) vec4f {
  let beside = v.px.x < 0.0 || v.px.x >= u.cell.x;
  let ink = rgb(cells[v.i + 1u]); let lines = select(cells[v.i + 3u], 0u, beside || gone(v.i));
  let own_ground = select(cells[v.i + 2u], 0x1000000u, beside);
  var c = rgb(select(own_ground, u.ground, (own_ground & 0x1000000u) != 0u));
  // How much of the dot the selection covers: less than all only at a round corner.
  var sel = 0.0;
  if (v.flags != 0u && !beside) {
    let r = u.round; let d = select(vec2f(r) - v.px, v.px - (u.cell - r), v.px > u.cell * 0.5);
    let top = v.px.y < u.cell.y * 0.5; let right = v.px.x > u.cell.x * 0.5;
    let corner = select(select(8u, 2u, top), select(16u, 4u, top), right);
    sel = select(1.0, clamp(r - length(max(d, vec2f(0))) + 0.5, 0.0, 1.0), (v.flags & corner) != 0u) * u.pick.a;
  }
  // With pictures or a backdrop behind the text, the terminal's own background is left out. Colours are then
  // already multiplied by a, how much of the dot is covered.
  var a = select(1.0, 0.0, u.through == 1.0 && (own_ground & 0x1000000u) != 0u);
  c = mix(c * a, u.pick.rgb, sel);
  a = mix(a, 1.0, sel);
  // What sticks out of the neighbours first, then the cell's own character.
  var text = vec4f(c, a);
  if (v.px.x < spill() && v.col > 0u) { text = inked(text, v.i - ${CELL}u, v.px.x + u.cell.x, v.px.y); }
  if (v.px.x >= u.cell.x - spill() && v.col + 1u < u.cols) { text = inked(text, v.i + ${CELL}u, v.px.x - u.cell.x, v.px.y); }
  text = inked(text, v.i, v.px.x, v.px.y);
  c = text.rgb; a = text.a;
  let kind = lines & 7u; let w = u.line; let y = floor(v.px.y); let x = floor(v.px.x);
  let under = min(u.baseline + w, u.cell.y - w);
  let col_ = rgb(cells[v.i + 4u]);
  if (kind != 0u) {
    var on = y >= under && y < under + w;
    if (kind == 2u) { let two = min(under + w * 2.0, u.cell.y - w); on = (y >= two && y < two + w) || (y >= two - 2.0 * w && y < two - w); }
    if (kind == 3u) { let wave = under + (sin(v.px.x / u.cell.x * 6.2832) * 0.5) * (2.0 * w) ; on = abs(v.px.y - wave) < w * 0.8; }
    if (kind == 4u) { on = on && (u32(x / w) % 2u == 0u); }
    if (kind == 5u) { on = on && (u32(x / (u.cell.x / 4.0)) % 4u != 3u); }
    if (on) { c = col_; a = 1.0; }
  }
  if ((lines & 8u) != 0u) { let s = round(u.baseline * 0.68); if (y >= s && y < s + w) { c = ink; a = 1.0; } }
  if ((lines & 16u) != 0u && y < w) { c = ink; a = 1.0; }
  return vec4f(c, a);
}`

// One graphics device, with the shader ready, for all terminals of a page.
let card
export const graphics = () => card ??= (async () => {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'low-power' })
  if (!adapter) return null
  const d = await adapter.requestDevice()
  // What the open terminals do when the device is lost. They share it for as long as the page lives, so a
  // callback of their own on it would keep each of them, and its memory, after it is closed.
  const users = new Set(), got = { d, users, lost: false }
  d.lost.then(() => { card = undefined; got.lost = true; for (const lost of [...users]) lost(); users.clear() })
  const format = navigator.gpu.getPreferredCanvasFormat(), module = d.createShaderModule({ code: SHADER })
  const pipe = await d.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] }, primitive: { topology: 'triangle-strip' } })
  return Object.assign(got, { format, pipe })
})().catch(() => null)

// Multi-character printable ASCII runs only arrive here for ligature signs (see `is_sign` in cells.blood).
const ASCII_SIGNS = /^[!-~]{2}/
// The texture that characters are drawn into is at least this wide and tall.
const TEXTURE = 2048
const UNIFORM = 112 // bytes of `U` in the shader

// See rows.js for a painter's interface. Returns null where there is no WebGPU.
export async function gpuPainter(t, onLost) {
  const got = await graphics()
  if (!got) return null
  if (got.lost) return gpuPainter(t, onLost)
  const { d, format, pipe, users } = got, { core, layout } = t, canvas = make('canvas', 'bt-canvas', null, { 'aria-hidden': 'true' }), ctx = canvas.getContext('webgpu')
  if (!ctx) return null
  ctx.configure({ device: d, format, alphaMode: 'opaque' })
  const uniform = d.createBuffer({ size: UNIFORM, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const u = new ArrayBuffer(UNIFORM), uf = new Float32Array(u), uu = new Uint32Array(u)
  // `slots` rows of `cols` cells are on the graphics card. The texture has room for `across` by
  // `down` characters of `cw` by `ch` dots, each with `spill` dots on both sides.
  let clear = false, cells, atlas, bind, slots = 0, cols = 0, rows = 0, across = 0, down = 0, brush, cw = 0, ch = 0, spill = 0
  users.add(onLost)
  const brushes = new OffscreenCanvas(1, 1)
  const widen = (w) => { brushes.width = w; brushes.height = ch; brush = brushes.getContext('2d', { willReadFrequently: true }) }
  t.el.stage.prepend(canvas)

  // Has room for a view in which every cell is different.
  const newAtlas = () => {
    const most = d.limits.maxTextureDimension2D, { dw, dh } = layout.cell
    spill = Math.ceil(dw * SPILL)
    const need = (wide) => Math.ceil((rows * cols + 1) / Math.floor(wide / (dw + 2 * spill))) * dh
    const width = need(TEXTURE) <= most ? TEXTURE : most
    const height = Math.min(most, Math.max(TEXTURE, need(width)))
    cw = dw; ch = dh
    across = Math.floor(width / (cw + 2 * spill)); down = Math.floor(height / ch)
    atlas?.destroy()
    atlas = d.createTexture({ size: [width, height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
    widen(cw * 2 + 2 * spill)
    core.forgetGlyphs()
    bind = null
  }
  // Lines, blocks and a prompt's arrows. Not all of them are drawn here; `block` returns whether it did.
  // None of them sticks out: they would lie over their neighbours twice.
  const isBlock = (cp) => (cp >= 0x2500 && cp < 0x25a0) || (cp >= 0xe0b0 && cp <= 0xe0b3)
  // They fill their cell exactly, so that they meet their neighbours in any font.
  const block = (cp, w, h) => {
    // Snap both edges to whole pixels so adjacent pieces meet without seams.
    const r = (x, y, a, b) => brush.fillRect(Math.round(x), Math.round(y), Math.round(x + a) - Math.round(x), Math.round(y + b) - Math.round(y))
    if (cp >= 0xe0b0 && cp <= 0xe0b3) {
      // The arrows between parts of a prompt.
      const x = cp < 0xe0b2 ? 0 : w, tip = w - x
      brush.beginPath(); brush.moveTo(x, 0); brush.lineTo(tip, h / 2); brush.lineTo(x, h)
      if (cp & 1) { brush.strokeStyle = '#fff'; brush.lineWidth = layout.cell.line; brush.stroke() } else brush.fill()
    } else if (cp >= 0x2581 && cp <= 0x2588) r(0, h * (0x2588 - cp) / 8, w, h * (cp - 0x2580) / 8)
    else if (cp >= 0x2589 && cp <= 0x258f) r(0, 0, w * (0x2590 - cp) / 8, h)
    else if (cp === 0x2580) r(0, 0, w, h / 2)
    else if (cp === 0x2590) r(w / 2, 0, w / 2, h)
    else if (cp >= 0x2591 && cp <= 0x2593) { brush.globalAlpha = (cp - 0x2590) / 4; r(0, 0, w, h); brush.globalAlpha = 1 }
    else if (cp >= 0x2596 && cp <= 0x259f) {
      // Quadrant bits: 1 top-left, 2 top-right, 4 bottom-left, 8 bottom-right.
      const q = [4, 8, 1, 13, 9, 7, 11, 2, 6, 14][cp - 0x2596]
      if (q & 1) r(0, 0, w / 2, h / 2)
      if (q & 2) r(w / 2, 0, w / 2, h / 2)
      if (q & 4) r(0, h / 2, w / 2, h / 2)
      if (q & 8) r(w / 2, h / 2, w / 2, h / 2)
    } else if (cp >= 0x256d && cp <= 0x2570) {
      // Round corners, from the middle of one side to the middle of another.
      const t = layout.cell.line, x = Math.floor((w - t) / 2) + t / 2, y = Math.floor((h - t) / 2) + t / 2, q = Math.min(w, h) / 2
      const right = cp === 0x256d || cp === 0x2570, under = cp === 0x256d || cp === 0x256e
      brush.strokeStyle = '#fff'; brush.lineWidth = t
      brush.beginPath(); brush.moveTo(x, under ? h : 0); brush.arcTo(x, y, right ? w : 0, y, q - t / 2); brush.lineTo(right ? w : 0, y); brush.stroke()
    } else {
      // Straight lines with their corners and crossings, as bits: left 1, right 2, up 4, down 8.
      const arms = { 0x2500: 3, 0x2502: 12, 0x250c: 10, 0x2510: 9, 0x2514: 6, 0x2518: 5, 0x251c: 14, 0x2524: 13, 0x252c: 11, 0x2534: 7, 0x253c: 15 }[cp]
      if (!arms) return false
      const t = layout.cell.line, x = Math.floor((w - t) / 2), y = Math.floor((h - t) / 2)
      if (arms & 1) brush.fillRect(0, y, x + t, t)
      if (arms & 2) brush.fillRect(x, y, w - x, t)
      if (arms & 4) brush.fillRect(x, 0, t, y + t)
      if (arms & 8) brush.fillRect(x, y, t, h - y)
    }
    return true
  }
  const drawGlyph = ({ face, wide, text }) => {
    const cp = text.codePointAt(0), w = cw * wide, bold = face & 1, italic = face & 2
    if (brushes.width < w + 2 * spill) widen(w + 2 * spill); else brush.clearRect(0, 0, w + 2 * spill, ch)
    brush.save()
    brush.translate(spill, 0)
    brush.fillStyle = '#fff'
    if (isBlock(cp)) { brush.beginPath(); brush.rect(0, 0, w, ch); brush.clip() }
    if (!isBlock(cp) || !block(cp, w, ch)) letter(text, w, wide, bold, italic)
    brush.restore()
  }
  const letter = (text, w, wide, bold, italic) => {
    // Asks for the part of the font that has it. The terminal draws again when that has come.
    if (text.codePointAt(0) > 126 && !document.fonts.check(layout.font(1, bold, italic), text)) document.fonts.load(layout.font(1, bold, italic), text).catch(() => {})
    brush.font = layout.font(layout.cell.dpr, bold, italic)
    brush.textBaseline = 'alphabetic'
    // What is clearly wider than its cells is made to fit, and signs drawn as a whole always, so that
    // each is in its cell. A narrower wide character stands in the
    // middle, and a word where it is read from.
    const natural = brush.measureText(text).width, over = natural > w * 1.05 || ASCII_SIGNS.test(text)
    if (over) brush.scale(w / natural, 1)
    const x = over || wide < 2 ? 0 : !JOINING.test(text) ? (w - natural) / 2 : RIGHT_TO_LEFT.test(text) ? w - natural : 0
    brush.fillText(text, x, layout.cell.baseline)
  }
  const drawNewGlyphs = () => {
    for (const g of core.newGlyphs()) {
      drawGlyph(g)
      const wide = cw + 2 * spill
      // The cells of a wide character or a word can fall into two rows of the texture.
      for (let part = 0; part < g.wide; part++) {
        const slot = g.slot + part
        if (slot >= across * down) continue
        // Only at its two ends does it stick out.
        const from = part ? spill : 0, to = part < g.wide - 1 ? spill + cw : wide
        const { data } = brush.getImageData(part * cw, 0, wide, ch)
        for (let y = 0; y < ch * wide * 4; y += wide * 4) { data.fill(0, y, y + from * 4); data.fill(0, y + to * 4, y + wide * 4) }
        d.queue.writeTexture({ texture: atlas, origin: [(slot % across) * wide, Math.floor(slot / across) * ch] }, data, { bytesPerRow: wide * 4, rowsPerImage: ch }, [wide, ch])
      }
    }
  }
  const sendCells = (top, count) => {
    const { changed, grid } = core.paint(top, count, slots, cols), row = cols * CELL
    // Neighbouring rows go in one piece.
    for (let i = 0, n; i < changed.length; i += n) {
      for (n = 1; changed[i + n] === changed[i] + n;) n++
      d.queue.writeBuffer(cells, changed[i] * row * 4, grid, changed[i] * row, n * row)
    }
  }
  return {
    name: 'gpu', scrolls: false, paintsPick: true,
    resized({ width, height, count }) {
      const { dpr } = layout.cell
      canvas.width = Math.max(1, Math.round(width * dpr)); canvas.height = Math.max(1, Math.round(height * dpr))
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`
      slots = Math.max(slots, count * 2)
    },
    recolour() {}, remeasure: newAtlas,
    draw(s, { top, count, offset }, { left, pick, through, hides }) {
      if (through !== clear) { clear = through; ctx.configure({ device: d, format, alphaMode: clear ? 'premultiplied' : 'opaque' }) }
      if (slots < count) slots = count * 2
      const size = slots * s.cols * CELL * 4, taller = count > rows
      rows = Math.max(rows, count)
      if (cols !== s.cols || cells?.size !== size) {
        cols = s.cols
        cells?.destroy()
        cells = d.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })
        newAtlas()
      } else if (!atlas || (taller && rows * cols >= across * down)) newAtlas()
      sendCells(top, count)
      // The texture is full: start anew with only what is in view.
      if (core.state().glyphs > across * down) { newAtlas(); sendCells(top, count) }
      drawNewGlyphs()
      bind ??= d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: { buffer: cells } }, { binding: 2, resource: atlas.createView() }] })
      // In the order of `U` in the shader. Negative row offsets wrap to i32 for `from_` and `to_`.
      const { dpr, line, baseline, round } = layout.cell, b = s.baseColor
      const pickKind = !s.hasPick ? 0 : s.pickIsBlock ? 2 : 1
      uf.set([canvas.width, canvas.height, cw, ch, Math.round(left * dpr), Math.round(-offset * dpr)])
      uu.set([cols, top % slots, slots, across, b, pickKind, s.fromCol, s.fromPlace - top, s.toCol, s.toPlace - top], 6)
      uf.set([...pick, line, baseline, round, clear ? 1 : 0], 16)
      uu[24] = hides ? 1 : 0
      d.queue.writeBuffer(uniform, 0, u)
      const commands = d.createCommandEncoder(), view = ctx.getCurrentTexture().createView()
      const pass = commands.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: clear ? [0, 0, 0, 0] : [(b >> 16 & 255) / 255, (b >> 8 & 255) / 255, (b & 255) / 255, 1] }] })
      pass.setPipeline(pipe); pass.setBindGroup(0, bind); pass.draw(4, cols * count); pass.end()
      d.queue.submit([commands.finish()])
      // Known only now, after `sendCells`.
      return !!core.state().blinks
    },
    done: () => d.queue.onSubmittedWorkDone(),
    close() { users.delete(onLost); canvas.remove(); cells?.destroy(); atlas?.destroy(); uniform.destroy() },
  }
}
