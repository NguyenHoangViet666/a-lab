import { rules } from '../engine'
import { h } from './dom'
import { groupColor, type Result } from './state'

function stain(gs: number[]): string {
  const cs = gs.map(groupColor)
  const step = 100 / cs.length
  const line = cs.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(',')
  return `--a:${cs[0]};--u:linear-gradient(90deg,${line})`
}

export const groupTag = (g: number) =>
  h('span', { className: 'gtag', style: `--a:${groupColor(g)}` }, h('i', { 'aria-hidden': 'true' }), rules.nhom[g].ten)

/** Một đoạn văn, câu dính được bôi, tên nhóm ghi bên lề. */
export function paragraph(r: Result, ch: number, pi: number, vis: Map<number, number[]>, open: number | null, live = true): HTMLElement {
  const c = r.chapters[ch]
  const p = c.paras[pi]
  if (p.kind === 'h') return h('h3', { className: 'ptitle', 'data-p': String(pi) }, p.text)
  if (p.kind === 'sep') return h('div', { className: 'psep', 'data-p': String(pi) }, p.text)
  const body = h('p')
  const seen = new Set<number>()
  const all = live ? r.marks.groupsBySentence : null
  let at = 0
  for (let s = p.first; s < p.first + p.count; s++) {
    const { start, end } = c.sents[s]
    if (start > at) body.append(p.text.slice(at, start))
    const text = p.text.slice(start, end)
    let gs = vis.get(s)
    if (gs && r.filter !== null) gs = [r.filter]
    if (gs) {
      gs.forEach((g) => seen.add(g))
      body.append(h('mark', {
        style: stain(gs), 'data-s': String(s),
        ...(live ? { role: 'button', tabindex: '0', 'aria-expanded': String(open === s), className: open === s ? 'on' : undefined } : {}),
      }, text))
    } else if (all && r.marks.isIgnored(ch, s)) {
      body.append(h('mark', { className: open === s ? 'ign on' : 'ign', 'data-s': String(s), role: 'button', tabindex: '0', 'aria-expanded': String(open === s), title: 'Câu đã bỏ qua' }, text))
    } else body.append(text)
    at = end
  }
  if (at < p.text.length) body.append(p.text.slice(at))
  return h('div', { className: 'para', 'data-p': String(pi) },
    seen.size ? h('div', { className: 'margin' }, ...[...seen].map(groupTag)) : null, body)
}
