import { rules } from '../engine'
import type { Result } from './state'

let palette: string[] = []

/** Băng nhuộm: vị trí các câu dính trong chương, tô theo màu nhóm. */
export function drawStrip(cv: HTMLCanvasElement, r: Result, ch: number, vertical: boolean) {
  const w = cv.clientWidth
  const h = cv.clientHeight
  if (!w || !h) return
  if (!palette.length) {
    const cs = getComputedStyle(document.documentElement)
    palette = rules.nhom.map((g) => cs.getPropertyValue(`--g-${g.id}`).trim())
  }
  const dpr = Math.min(3, devicePixelRatio || 1)
  cv.width = w * dpr
  cv.height = h * dpr
  const x = cv.getContext('2d')!
  x.scale(dpr, dpr)
  const c = r.chapters[ch]
  const pos = offsets(r, ch)
  const all = pos[pos.length - 1] || 1
  const len = vertical ? h : w
  const thick = vertical ? w : h
  for (const [s, gs] of r.visible(ch)) {
    const a = (pos[s] / all) * len
    const b = Math.max(1.5, ((pos[s + 1] - pos[s]) / all) * len - (c.sents.length < len / 3 ? 1 : 0))
    const show = r.filter === null ? gs : [r.filter]
    show.forEach((g, i) => {
      x.fillStyle = palette[g]
      const t = thick / show.length
      if (vertical) x.fillRect(i * t, a, t, b)
      else x.fillRect(a, i * t, b, t)
    })
  }
}

const cache = new WeakMap<object, number[]>()
/** Số ký tự cộng dồn tới đầu mỗi câu. */
export function offsets(r: Result, ch: number): number[] {
  const c = r.chapters[ch]
  let o = cache.get(c)
  if (!o) {
    o = [0]
    for (const s of c.sents) o.push(o[o.length - 1] + s.end - s.start)
    cache.set(c, o)
  }
  return o
}
