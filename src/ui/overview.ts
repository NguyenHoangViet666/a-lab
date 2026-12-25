import { rules } from '../engine'
import { percent } from '../engine/tally'
import { h, num } from './dom'
import { groupColor, type Result } from './state'
import { drawStrip } from './strip'

export const DISCLAIMER = 'Đo dấu hiệu câu chữ, không kết luận ai viết.'

export function overview(r: Result, name: string, open: (ch: number, filter?: number) => void): HTMLElement {
  const many = r.chapters.length > 1
  const big = h('p', { className: 'big' })
  const counts = h('p')
  const readout = h('p', { className: 'muted readout' })
  const share = (t: { flagged: number; total: number }) => (t.total ? (t.flagged / t.total) * 100 : 0)

  /* Biểu đồ % từng chương */
  const bars = r.chapters.map((c, i) =>
    h('button', { type: 'button', className: 'col', tabindex: i ? '-1' : '0', onclick: () => open(i), onfocus: () => tell(i), onmouseenter: () => tell(i), 'data-t': c.title },
      h('i')))
  const tell = (i: number) => {
    const t = r.tallies[i]
    readout.textContent = `${r.chapters[i].title}, ${percent(t)}, ${num(t.flagged)} trên ${num(t.total)} câu`
  }
  const axis = h('div', { className: 'axis', 'aria-hidden': 'true' })
  const plot = h('div', { className: 'plot', role: 'group', 'aria-label': 'Phần trăm câu dính theo chương', onkeydown: (e: KeyboardEvent) => {
    const i = bars.indexOf(document.activeElement as HTMLButtonElement)
    const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1
    if (i < 0 || !bars[j]) return
    e.preventDefault()
    bars[i].tabIndex = -1
    bars[j].tabIndex = 0
    bars[j].focus()
  } }, ...bars)

  /* Nhóm dấu hiệu */
  const groups = rules.nhom.map((g, i) => {
    const fill = h('i')
    const n = h('span', { className: 'n' })
    const box = h('input', { type: 'checkbox', id: `nhom-${g.id}`, checked: !r.marks.off.has(i), onchange: () => { r.toggleGroup(i); update() } })
    const row = h('li', { style: `--a:${groupColor(i)}` }, box, h('label', { for: box.id }, g.ten), n, h('span', { className: 'track', 'aria-hidden': 'true' }, fill))
    return { row, fill, n }
  })

  /* Danh sách chương */
  let byShare = false
  const cells = r.chapters.map((c, i) => {
    const cv = h('canvas', { 'aria-hidden': 'true' })
    const pc = h('td', { className: 'pc' })
    const ct = h('td', { className: 'ct' })
    const tr = h('tr', { onclick: () => open(i) },
      h('td', { className: 'name' }, h('button', { type: 'button', className: 'link', onclick: (e: Event) => { e.stopPropagation(); open(i) } }, c.title)),
      h('td', { className: 'st' }, cv), ct, pc)
    return { tr, cv, pc, ct, i }
  })
  const seen = new Set<number>()
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const i = +(e.target as HTMLElement).dataset.i!
      if (e.isIntersecting) { seen.add(i); drawStrip(cells[i].cv, r, i, false) } else seen.delete(i)
    }
  }, { rootMargin: '300px' })
  cells.forEach((c) => { c.cv.dataset.i = String(c.i); io.observe(c.cv) })
  const ro = new ResizeObserver(() => { if (el.isConnected) seen.forEach((i) => drawStrip(cells[i].cv, r, i, false)) })
  const tbody = h('tbody', null, ...cells.map((c) => c.tr))
  const sort = h('button', { type: 'button', className: 'btn small', 'aria-pressed': 'false', onclick: () => {
    byShare = !byShare
    sort.setAttribute('aria-pressed', String(byShare))
    order()
  } }, 'Dính nhiều xếp trước')
  const order = () => tbody.append(...[...cells].sort((a, b) => (byShare ? share(r.tallies[b.i]) - share(r.tallies[a.i]) : 0) || a.i - b.i).map((c) => c.tr))

  const update = () => {
    const t = r.total
    big.textContent = percent(t)
    counts.textContent = t.flagged ? `${num(t.flagged)} trên ${num(t.total)} câu có dấu hiệu.` : `Không câu nào dính trong ${num(t.total)} câu.`
    const top = Math.max(1, ...t.byGroup)
    groups.forEach((g, i) => {
      const off = r.marks.off.has(i)
      g.row.classList.toggle('off', off)
      g.fill.style.width = `${(t.byGroup[i] / top) * 100}%`
      g.n.textContent = off ? 'Không tính' : `${num(t.byGroup[i])} câu, ${percent({ flagged: t.byGroup[i], total: t.total })}`
    })
    const max = Math.max(10, Math.ceil(Math.max(...r.tallies.map(share)) / 10) * 10)
    axis.replaceChildren(h('span', null, `${max}%`), h('span', null, `${max / 2}%`), h('span', null, '0%'))
    bars.forEach((b, i) => {
      ;(b.firstChild as HTMLElement).style.height = `${(share(r.tallies[i]) / max) * 100}%`
      b.setAttribute('aria-label', `${r.chapters[i].title}, ${percent(r.tallies[i])}`)
    })
    cells.forEach((c, i) => {
      c.pc.textContent = percent(r.tallies[i])
      c.ct.textContent = `${num(r.tallies[i].flagged)}/${num(r.tallies[i].total)}`
    })
    readout.textContent = 'Chọn một cột để mở chương.'
    seen.forEach((i) => drawStrip(cells[i].cv, r, i, false))
    if (byShare) order()
  }

  const el = h('main', { className: 'over-view' },
    h('section', { className: many ? 'top' : 'top single' },
      h('div', { className: 'score' },
        h('h1', null, name), big, h('p', { className: 'disc' }, DISCLAIMER), counts,
        h('button', { type: 'button', className: 'btn main', onclick: () => open(0) }, many ? 'Đọc từ chương đầu' : 'Đọc bản thảo')),
      many ? h('div', { className: 'chart' }, h('h2', null, `Tỷ lệ câu dính của ${num(r.chapters.length)} chương`), h('div', { className: 'frame' }, axis, plot), readout) : null),
    h('div', { className: 'cols' },
      h('section', null, h('h2', null, 'Nhóm dấu hiệu'),
        h('p', { className: 'muted' }, 'Bỏ chọn nhóm nào thì nhóm đó không tính vào %. Một câu có thể thuộc nhiều nhóm.'),
        h('ul', { className: 'groups' }, ...groups.map((g) => g.row))),
      h('section', null,
        h('div', { className: 'hrow' }, h('h2', null, many ? 'Các chương' : 'Vị trí câu dính'), many && sort),
        h('table', { className: 'chaps' },
          h('thead', null, h('tr', null, h('th', null, 'Chương'), h('th', { className: 'st' }, 'Từ đầu đến cuối chương'), h('th', { className: 'ct' }, 'Câu dính'), h('th', { className: 'pc' }, '%'))),
          tbody))))
  ro.observe(tbody)
  update()
  return el
}
