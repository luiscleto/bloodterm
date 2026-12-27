// Pictures from programs, as canvases beside the text: those below it in one box, the rest in
// another. Both painters use this.
import { make } from './dom.js'

// Decoded pictures kept: this many images, and bytes for all of them together. An image that moves
// only does if its pictures take less than a quarter of that.
const MOST = 32, MOST_BYTES = 128 << 20
// Decoded at the same time, the others wait. A browser can't be stopped once it began.
const MOST_AT_ONCE = 4
// What the canvases in view may take together. More are left out.
const MOST_DRAWN = 128 << 20
// For one that moves without saying how fast, in ms.
const USUAL_TIME = 40, SHORTEST_TIME = 16

const withAlpha = (rgb) => {
  const out = new Uint8ClampedArray(rgb.length / 3 * 4)
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { out[j] = rgb[i]; out[j + 1] = rgb[i + 1]; out[j + 2] = rgb[i + 2]; out[j + 3] = 255 }
  return out
}
const decode = async ({ format, w, h, data }) => {
  if (!format.startsWith('rgb')) {
    const picture = await createImageBitmap(new Blob([data], { type: `image/${format}` }))
    if (picture.width === w && picture.height === h) return picture
    // Its head said something else, and all the rest goes by that.
    try { return await createImageBitmap(picture, { resizeWidth: w, resizeHeight: h }) } finally { picture.close() }
  }
  return createImageBitmap(new ImageData(format === 'rgb' ? withAlpha(data) : new Uint8ClampedArray(data.buffer, data.byteOffset, w * h * 4), w, h))
}

export function pictures(t) {
  const { core, layout } = t, calm = matchMedia('(prefers-reduced-motion: reduce)')
  const [under, above] = [0, 1].map(() => make('div', 'bt-pictures', null, { 'aria-hidden': 'true' }))
  // What is on the page, by all its numbers: { el, id, y, and what `paint` needs }.
  const shown = new Map()
  // Decoded images by id, the last used at the end: { gen, begun, frames, times, bytes, at, timer }.
  const images = new Map()
  let underWay = 0

  const drop = (id) => {
    const i = images.get(id)
    if (!i) return
    clearTimeout(i.timer)
    images.delete(id)
    for (const f of i.frames ?? []) f.close?.()
  }
  const load = async (id, image) => {
    const root = core.image(id, 0)
    if (!root) return
    const first = await decode(root), size = first.width * first.height * 4, frames = [first], times = [root.ms]
    if (root.moves && !calm.matches && size * (root.count + 1) < MOST_BYTES / 4) {
      for (let n = 1; n <= root.count; n++) {
        const f = core.image(id, n)
        if (!f) break
        const picture = await decode(f), c = new OffscreenCanvas(first.width, first.height), g = c.getContext('2d')
        if (f.base && frames[f.base - 1]) g.drawImage(frames[f.base - 1], 0, 0)
        else if (f.color & 255) { g.fillStyle = `rgba(${f.color >>> 24},${f.color >> 16 & 255},${f.color >> 8 & 255},${(f.color & 255) / 255})`; g.fillRect(0, 0, c.width, c.height) }
        if (f.replaces) g.clearRect(f.x, f.y, picture.width, picture.height)
        g.drawImage(picture, f.x, f.y)
        picture.close()
        frames.push(c); times.push(f.ms)
      }
    }
    // Forgotten or changed in the meantime.
    if (images.get(id) !== image) { for (const f of frames) f.close?.(); return }
    Object.assign(image, { frames, times, bytes: size * frames.length })
    let bytes = 0
    for (const i of images.values()) bytes += i.bytes
    const seen = new Set([...shown.values()].map((p) => p.id))
    for (const [old, i] of images) if (bytes > MOST_BYTES && !seen.has(old)) { bytes -= i.bytes; drop(old) }
    // All that is left is in view. This one stays empty, instead of taking turns with the others.
    if (bytes > MOST_BYTES) { for (const f of frames) f.close?.(); image.frames = null; image.bytes = 0; return }
    for (const p of shown.values()) if (p.id === id) paint(p)
    if (frames.length > 1) step(id, image)
    t.schedule()
  }
  // The next picture of one that moves, as long as somebody can see it.
  const step = (id, image) => {
    if (images.get(id) !== image) return
    // A picture without a time is only there to build others on.
    let turns = 0
    do image.at = (image.at + 1) % image.frames.length; while (!image.times[image.at] && ++turns < image.frames.length)
    let seen = false
    for (const p of shown.values()) if (p.id === id) { seen = true; paint(p) }
    image.timer = seen ? setTimeout(step, Math.max(SHORTEST_TIME, image.times[image.at] || USUAL_TIME), id, image) : 0
  }
  const loadNext = () => {
    for (const [id, i] of images) {
      if (underWay >= MOST_AT_ONCE) return
      if (i.begun) continue
      i.begun = true
      underWay++
      load(id, i).catch(() => {}).finally(() => { underWay--; loadNext() })
    }
  }
  // Says that an image is used, and loads it if it is new or has changed.
  const use = (id, gen) => {
    let i = images.get(id)
    if (i && i.gen !== gen) { drop(id); i = null }
    if (i) {
      images.delete(id); images.set(id, i)
      if (i.frames?.length > 1 && !i.timer) step(id, i)
      return
    }
    images.set(id, i = { gen, begun: false, frames: null, times: [], bytes: 0, at: 0, timer: 0 })
    for (const old of images.keys()) { if (images.size <= MOST) break; drop(old) }
    loadNext()
  }

  const paint = (p) => {
    const image = images.get(p.id), picture = image?.frames?.[image.at]
    if (!picture) return
    const { sx, sy, sw, sh, w, h, piece } = p, { dpr } = layout.cell
    // No more dots than the screen shows.
    const cw = Math.max(1, Math.round(piece ? w * dpr : Math.min(sw, w * dpr))), ch = Math.max(1, Math.round(piece ? h * dpr : Math.min(sh, h * dpr)))
    if (p.el.width !== cw || p.el.height !== ch) { p.el.width = cw; p.el.height = ch }
    const g = p.el.getContext('2d')
    g.clearRect(0, 0, cw, ch)
    g.imageSmoothingQuality = 'high'
    if (!piece) { g.drawImage(picture, sx, sy, sw, sh, 0, 0, cw, ch); return }
    // The whole picture, as large as its box allows and in its middle, behind the piece's window.
    const one = w / p.across * dpr, bw = p.cols * one, bh = p.rows * h * dpr, k = Math.min(bw / sw, bh / sh)
    g.drawImage(picture, sx, sy, sw, sh, (bw - sw * k) / 2 - p.dx * one, (bh - sh * k) / 2 - p.dy * h * dpr, sw * k, sh * k)
  }
  // Explicit cell dimensions first; if only one is given, keep the aspect ratio; else native dots.
  const sizeOf = (p) => {
    const { dpr, w, h } = layout.cell
    if (p.piece) return { w: p.across * w, h }
    return {
      w: p.ownCols ? p.ownCols * w : p.ownRows ? p.ownRows * h * p.sw / p.sh : p.sw / dpr,
      h: p.ownRows ? p.ownRows * h : p.ownCols ? p.ownCols * w * p.sh / p.sw : p.sh / dpr,
    }
  }

  return {
    under, above,
    // Returns whether some lie below the text.
    draw(s, { top, count }) {
      const { dpr, dw, dh } = layout.cell, keep = new Set(), times = new Map()
      let below = false, room = MOST_DRAWN
      // A program that takes its pictures back frees their memory.
      if (!s.pictures && images.size) for (const id of [...images.keys()]) drop(id)
      for (const p of s.pictures ? core.pictures(top, count) : []) {
        if (!p.sw || !p.sh) continue
        // The same picture can be there twice.
        const same = `${Object.values(p).join()} ${dw} ${dh}`, n = times.get(same) ?? 0, key = `${same} ${n}`, size = sizeOf(p)
        times.set(same, n + 1)
        const need = (p.piece ? size.w * size.h * dpr * dpr : Math.min(p.sw, size.w * dpr) * Math.min(p.sh, size.h * dpr)) * 4
        if (need > room) continue
        room -= need
        keep.add(key)
        use(p.id, p.gen)
        let had = shown.get(key)
        // A piece's dx and dy are its column and row in the picture, not an offset.
        const dx = p.piece ? 0 : p.dx / dpr, dy = p.piece ? 0 : p.dy / dpr
        if (!had) {
          had = { ...p, ...size, el: document.createElement('canvas'), y: NaN }
          had.el.style.cssText = `left:${layout.at(0, p.col).x + dx}px;width:${had.w}px;height:${had.h}px`
          shown.set(key, had)
          paint(had)
        }
        const y = layout.at(p.place, 0).y + dy, box = p.z < 0 && !p.piece ? under : above
        if (had.y !== y) { had.el.style.top = `${y}px`; had.y = y }
        if (had.el.parentNode !== box) box.append(had.el)
        below ||= box === under
      }
      for (const [k, p] of shown) if (!keep.has(k)) { p.el.remove(); shown.delete(k) }
      return below
    },
    close() { for (const id of [...images.keys()]) drop(id); under.remove(); above.remove() },
  }
}
