import { rules } from '../engine'
import { percent } from '../engine/tally'
import type { Hit } from '../engine/types'
import { h, num } from './dom'
import { DISCLAIMER } from './overview'
import { groupTag, paragraph } from './paragraph'
import { groupColor, groupOf, type Result } from './state'
import { drawStrip, offsets } from './strip'

const BLOCK = 24 // số đoạn trong một khối dựng cùng lúc

export interface Reader { el: HTMLElement; key: (e: KeyboardEvent) => void; mounted: () => void }

export function reader(r: Result, startAt: number): Reader {
  let ch = startAt
  let open: number | null = null // câu đang mở bảng lý do
  let cursor = -1 // câu vừa đứng, để nhảy trước hoặc sau
  let vis = r.visible(ch)
  let flagged: number[] = []

  const page = h('div', { className: 'page', tabindex: '-1' })
  const strip = h('canvas', { 'aria-hidden': 'true' })
  const eye = h('i', { 'aria-hidden': 'true' })
  const rail = h('div', { className: 'rail', title: 'Khúc nào dính dày. Bấm để nhảy tới.' }, strip, eye)
  const panel = h('aside', { className: 'panel', tabindex: '-1', 'aria-label': 'Lý do câu này dính' })
  const pick = h('select', { id: 'chuong', 'aria-label': 'Chương', onchange: () => go(pick.selectedIndex) }, ...r.chapters.map(() => h('option')))
  const pc = h('strong')
  const ct = h('span', { className: 'muted' })
  const undo = h('button', { type: 'button', className: 'btn small', onclick: () => doUndo() }, 'Hoàn tác')
  const prevCh = h('button', { type: 'button', className: 'btn small', 'aria-label': 'Chương trước', onclick: () => go(ch - 1) }, h('span', null, 'Chương '), 'trước')
  const nextCh = h('button', { type: 'button', className: 'btn small', 'aria-label': 'Chương sau', onclick: () => go(ch + 1) }, h('span', null, 'Chương '), 'sau')
  const chips = h('div', { className: 'chips', role: 'group', 'aria-label': 'Lọc theo nhóm dấu hiệu' })
  const toast = h('div', { className: 'toast', role: 'status' })
  const el = h('main', { className: 'reader' },
    h('div', { className: 'tools' },
      h('div', { className: 'row' }, r.chapters.length > 1 && prevCh, pick, r.chapters.length > 1 && nextCh,
        h('div', { className: 'now' }, h('p', null, pc, ' ', ct), h('p', { className: 'disc' }, DISCLAIMER)), undo),
      chips),
    page, rail, panel, toast)

  /* ---------- Dựng phần chữ đang nhìn thấy ---------- */
  let blocks: HTMLElement[] = []
  const live = new Set<number>()
  let io: IntersectionObserver
  const fill = (b: number) => {
    if (live.has(b)) return
    live.add(b)
    const n = r.chapters[ch].paras.length
    const kids: HTMLElement[] = []
    for (let i = b * BLOCK; i < Math.min(n, (b + 1) * BLOCK); i++) kids.push(paragraph(r, ch, i, vis, open))
    blocks[b].replaceChildren(...kids)
    blocks[b].style.height = ''
  }
  const empty = (b: number) => {
    if (!live.delete(b)) return
    blocks[b].style.height = `${blocks[b].offsetHeight}px`
    blocks[b].replaceChildren()
  }
  const redraw = (pi: number) => {
    const b = Math.floor(pi / BLOCK)
    if (!live.has(b)) return
    const old = blocks[b].children[pi % BLOCK]
    const had = old.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.s : undefined
    const now = paragraph(r, ch, pi, vis, open)
    old.replaceWith(now)
    if (had) now.querySelector<HTMLElement>(`[data-s="${had}"]`)?.focus({ preventScroll: true })
  }

  const build = () => {
    io?.disconnect()
    live.clear()
    const c = r.chapters[ch]
    blocks = []
    for (let i = 0; i < c.paras.length; i += BLOCK) {
      let height = 0
      for (const p of c.paras.slice(i, i + BLOCK)) height += Math.ceil(p.text.length / 62) * 33 + 18
      blocks.push(h('div', { className: 'block', style: `height:${height}px`, 'data-b': String(i / BLOCK) }))
    }
    const sheet = h('article', { className: 'sheet' })
    if (!flagged.length) {
      sheet.append(h('p', { className: 'none' }, r.filter === null
        ? 'Chương này không có câu nào dính.'
        : `Chương này không có câu nào thuộc nhóm ${rules.nhom[r.filter].ten}.`))
    }
    sheet.append(...blocks)
    if (ch + 1 < r.chapters.length) sheet.append(h('button', { type: 'button', className: 'btn', onclick: () => go(ch + 1) }, 'Đọc tiếp chương sau'))
    page.replaceChildren(sheet)
    io = new IntersectionObserver((es) => {
      for (const e of es) {
        const b = +(e.target as HTMLElement).dataset.b!
        if (e.isIntersecting) fill(b)
        else if (!blocks[b].contains(document.activeElement)) empty(b)
      }
    }, { root: page, rootMargin: '1200px 0px' })
    blocks.forEach((b) => io.observe(b))
  }

  /* ---------- Số liệu và bộ lọc ---------- */
  const recalc = () => {
    vis = r.visible(ch)
    flagged = [...vis.keys()].sort((a, b) => a - b)
  }
  const head = () => {
    const t = r.tallies[ch]
    r.chapters.forEach((c, i) => { pick.options[i].textContent = `${c.title} (${percent(r.tallies[i])})` })
    pick.selectedIndex = ch
    pc.textContent = percent(t)
    ct.textContent = `${num(t.flagged)} trên ${num(t.total)} câu dính` + (r.chapters.length > 1 ? `, toàn bộ ${percent(r.total)}` : '')
    undo.disabled = !r.undo.length
    prevCh.disabled = ch === 0
    nextCh.disabled = ch === r.chapters.length - 1
    const chip = (g: number | null, label: string, n: number) =>
      h('button', { type: 'button', className: 'chip', 'aria-pressed': String(r.filter === g), style: g === null ? undefined : `--a:${groupColor(g)}`, onclick: () => setFilter(r.filter === g ? null : g) },
        g !== null && h('i', { 'aria-hidden': 'true' }), `${label} ${num(n)}`)
    const focus = chips.contains(document.activeElement) ? [...chips.children].indexOf(document.activeElement!) : -1
    chips.replaceChildren(chip(null, 'Tất cả', t.flagged),
      ...rules.nhom.flatMap((g, i) => (t.byGroup[i] || r.filter === i ? [chip(i, g.ten, t.byGroup[i])] : [])))
    if (focus >= 0) (chips.children[focus] as HTMLElement | undefined)?.focus()
    drawStrip(strip, r, ch, true)
  }
  const setFilter = (g: number | null) => {
    r.filter = g
    const top = topSentence()
    close(false)
    recalc()
    build()
    head()
    if (top > 0) jump(top, 'start')
  }

  /* ---------- Di chuyển ---------- */
  const go = (i: number, at?: 'first' | 'last') => {
    if (!r.chapters[i]) return
    ch = i
    open = null
    cursor = -1
    renderPanel()
    recalc()
    build()
    head()
    page.scrollTop = 0
    if (at && flagged.length) select(at === 'first' ? flagged[0] : flagged[flagged.length - 1])
  }
  const jump = (s: number, block: ScrollLogicalPosition = 'center') => {
    const pi = r.chapters[ch].sents[s]?.para
    if (pi === undefined) return
    const b = Math.floor(pi / BLOCK)
    for (const k of [b - 1, b, b + 1]) if (blocks[k]) fill(k)
    const target = () => blocks[b].querySelector<HTMLElement>(`[data-s="${s}"]`) ?? (blocks[b].children[pi % BLOCK] as HTMLElement)
    target().scrollIntoView({ block: innerWidth < 900 && open !== null ? 'start' : block })
  }
  const select = (s: number, focusPanel = false) => {
    const before = open
    open = s
    cursor = s
    renderPanel()
    if (before !== null && before !== s) redraw(r.chapters[ch].sents[before].para)
    const c = r.chapters[ch]
    fill(Math.floor(c.sents[s].para / BLOCK))
    redraw(c.sents[s].para)
    jump(s)
    if (focusPanel) panel.focus({ preventScroll: true })
    else blocks[Math.floor(c.sents[s].para / BLOCK)].querySelector<HTMLElement>(`[data-s="${s}"]`)?.focus({ preventScroll: true })
  }
  const step = (d: 1 | -1) => {
    const from = cursor >= 0 ? cursor : topSentence() - (d > 0 ? 1 : 0)
    const next = d > 0 ? flagged.find((s) => s > from) : flagged.findLast((s) => s < from)
    if (next !== undefined) { select(next); return }
    for (let i = ch + d; r.chapters[i]; i += d) if (r.visible(i).size) { go(i, d > 0 ? 'first' : 'last'); return }
    say(d > 0 ? 'Đây là câu dính cuối cùng.' : 'Đây là câu dính đầu tiên.')
  }
  const close = (refocus = true) => {
    if (open === null) return
    const s = open
    open = null
    renderPanel()
    redraw(r.chapters[ch].sents[s].para)
    if (refocus) blocks[Math.floor(r.chapters[ch].sents[s].para / BLOCK)]?.querySelector<HTMLElement>(`[data-s="${s}"]`)?.focus({ preventScroll: true })
  }

  /* ---------- Bỏ qua và hoàn tác ---------- */
  const say = (msg: string, undoable = false) => {
    clearTimeout(timer)
    toast.replaceChildren(h('span', null, msg), ...(undoable ? [h('button', { type: 'button', className: 'btn small', onclick: () => doUndo() }, 'Hoàn tác')] : []))
    toast.classList.add('show')
    timer = window.setTimeout(() => toast.classList.remove('show'), undoable ? 7000 : 2500)
  }
  let timer = 0
  const refresh = (s: number) => {
    recalc()
    head()
    renderPanel()
    redraw(r.chapters[ch].sents[s].para)
  }
  const ignore = (on: boolean) => {
    if (open === null) return
    r.setIgnored(ch, open, on)
    refresh(open)
    panel.focus({ preventScroll: true })
    say(on ? `Đã bỏ qua. Chương này còn ${percent(r.tallies[ch])}.` : `Đã tính lại. Chương này là ${percent(r.tallies[ch])}.`, true)
  }
  const doUndo = () => {
    const u = r.undoLast()
    if (!u) return
    if (u.ch !== ch) go(u.ch)
    select(u.sent)
    refresh(u.sent)
    say(`Đã hoàn tác. Chương này là ${percent(r.tallies[ch])}.`)
  }

  /* ---------- Bảng lý do ---------- */
  const reason = (hit: Hit) => {
    const l = rules.luat[hit.rule]
    const p = r.chapters[ch].paras[r.chapters[ch].sents[hit.sent].para]
    const words = [...new Set(hit.spans.map(([a, b]) => p.text.slice(a, b).trim()))].filter(Boolean)
    const unit = l.phep === 'nhieu-chuong' ? 'chương' : l.phep && l.phep !== 'hai-cham' && l.phep !== 'gach-ngang' ? 'câu liền nhau' : `lần trong ${num(l.cuaSo ?? 300)} chữ`
    return h('section', { style: `--a:${groupColor(groupOf[hit.rule])}` },
      groupTag(groupOf[hit.rule]), h('h3', null, l.ten),
      h('dl', null,
        words.length ? h('dt', null, 'Chữ gây dính') : null, words.length ? h('dd', null, ...words.map((w) => h('q', null, w))) : null,
        hit.dem ? h('dt', null, 'Mức lặp') : null, hit.dem ? h('dd', null, `${hit.dem} ${unit}, tính từ ${l.nguong}.`) : null,
        h('dt', null, 'Lý do'), h('dd', null, l.lyDo),
        h('dt', null, 'Hướng sửa'), h('dd', null, l.huongSua)))
  }
  const renderPanel = () => {
    el.classList.toggle('has-panel', open !== null)
    if (open === null) {
      panel.replaceChildren(h('div', { className: 'idle' },
        h('p', null, 'Chọn một câu được bôi màu để xem lý do và hướng sửa.'),
        h('dl', { className: 'keys' },
          ...([['J', 'Câu dính sau'], ['K', 'Câu dính trước'], ['Enter', 'Mở bảng lý do'], ['Esc', 'Đóng bảng'], ['B', 'Bỏ qua câu đang mở'], ['Z', 'Hoàn tác']] as const)
            .flatMap(([k, t]) => [h('dt', null, h('kbd', null, k)), h('dd', null, t)]))))
      return
    }
    const s = open
    const off = r.marks.isIgnored(ch, s)
    const hits = r.chapters[ch].hits.filter((x) => x.sent === s && !r.marks.off.has(groupOf[x.rule]))
    const sn = r.chapters[ch].sents[s]
    panel.replaceChildren(
      h('div', { className: 'phead' },
        h('button', { type: 'button', className: 'btn small', onclick: () => step(-1) }, 'Câu trước'),
        h('button', { type: 'button', className: 'btn small', onclick: () => step(1) }, 'Câu sau'),
        h('button', { type: 'button', className: 'btn small quiet', onclick: () => close() }, 'Đóng')),
      h('blockquote', null, r.chapters[ch].paras[sn.para].text.slice(sn.start, sn.end)),
      h('button', { type: 'button', className: 'btn', onclick: () => ignore(!off) }, off ? 'Tính lại câu này' : 'Bỏ qua, câu này viết có chủ ý'),
      ...hits.map(reason))
    panel.scrollTop = 0
  }

  /* ---------- Dải dọc ---------- */
  const topSentence = (): number => {
    const y = page.getBoundingClientRect().top + 8
    for (const b of live) {
      const box = blocks[b].getBoundingClientRect()
      if (box.bottom < y || box.top > y + page.clientHeight) continue
      for (const k of blocks[b].children) if (k.getBoundingClientRect().bottom > y) {
        const p = r.chapters[ch].paras[+(k as HTMLElement).dataset.p!]
        return Math.min(p.first, r.chapters[ch].sents.length - 1)
      }
    }
    return 0
  }
  const look = () => {
    const pos = offsets(r, ch)
    const all = pos[pos.length - 1] || 1
    const a = page.scrollHeight <= page.clientHeight + 1 ? 0 : pos[topSentence()] / all
    const span = Math.min(1, page.clientHeight / page.scrollHeight)
    eye.style.top = `${Math.min(a, 1 - span) * 100}%`
    eye.style.height = `${span * 100}%`
  }
  let ticking = false
  page.addEventListener('scroll', () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => { ticking = false; look() })
  }, { passive: true })
  rail.addEventListener('click', (e) => {
    const f = (e.clientY - rail.getBoundingClientRect().top) / rail.clientHeight
    const pos = offsets(r, ch)
    const s = Math.max(0, pos.findIndex((p) => p > f * pos[pos.length - 1]) - 1)
    jump(s)
    cursor = s - 1
  })
  new ResizeObserver(() => { if (el.isConnected) { drawStrip(strip, r, ch, true); look() } }).observe(rail)

  page.addEventListener('click', (e) => {
    const m = (e.target as HTMLElement).closest<HTMLElement>('mark[data-s]')
    if (!m || String(getSelection()).trim()) return
    const s = +m.dataset.s!
    if (s === open) close()
    else {
      const y = m.getBoundingClientRect()
      const top = page.scrollTop
      select(s)
      // Câu đang nằm gọn trong màn hình thì giữ nguyên chỗ đọc.
      if (innerWidth >= 900 && y.top > page.getBoundingClientRect().top) page.scrollTop = top
    }
  })

  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const t = e.target as HTMLElement
    if (t.matches('select, input, textarea')) return
    const mark = t.closest<HTMLElement>('mark[data-s]')
    const k = e.key.toLowerCase()
    if ((k === 'enter' || k === ' ') && mark) select(+mark.dataset.s!, true)
    else if (k === 'j') step(1)
    else if (k === 'k') step(-1)
    else if (k === 'escape') close()
    else if (k === 'b' && open !== null) ignore(!r.marks.isIgnored(ch, open))
    else if (k === 'z') doUndo()
    else return
    e.preventDefault()
  }

  return { el, key, mounted: () => { go(ch); look() } }
}
