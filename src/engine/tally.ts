import type { Chapter } from './types'

export interface Tally {
  flagged: number
  total: number
  /** Số câu dính theo từng nhóm. Một câu có thể nằm ở nhiều nhóm. */
  byGroup: number[]
}

/** Trạng thái chấm: nhóm nào đang tính, câu nào được bỏ qua. */
export class Marks {
  off = new Set<number>()
  private ignored = new Map<number, Set<number>>()

  constructor(private groupOf: number[], private groups: number) {}

  isIgnored = (ch: number, sent: number) => !!this.ignored.get(ch)?.has(sent)

  setIgnored(ch: number, sent: number, on: boolean) {
    let s = this.ignored.get(ch)
    if (!s) this.ignored.set(ch, (s = new Set()))
    if (on) s.add(sent)
    else s.delete(sent)
  }

  /** Nhóm đang tính của từng câu dính, kể cả câu đã bỏ qua. */
  groupsBySentence(c: Chapter): Map<number, number[]> {
    const m = new Map<number, number[]>()
    for (const h of c.hits) {
      const g = this.groupOf[h.rule]
      if (this.off.has(g)) continue
      const a = m.get(h.sent)
      if (!a) m.set(h.sent, [g])
      else if (!a.includes(g)) a.push(g)
    }
    return m
  }

  tally(c: Chapter, ch: number): Tally {
    const byGroup = new Array<number>(this.groups).fill(0)
    let flagged = 0
    for (const [s, gs] of this.groupsBySentence(c)) {
      if (this.isIgnored(ch, s)) continue
      flagged++
      for (const g of gs) byGroup[g]++
    }
    return { flagged, total: c.sents.length, byGroup }
  }
}

export function sum(ts: Tally[]): Tally {
  const out: Tally = { flagged: 0, total: 0, byGroup: ts[0]?.byGroup.map(() => 0) ?? [] }
  for (const t of ts) {
    out.flagged += t.flagged
    out.total += t.total
    t.byGroup.forEach((n, i) => (out.byGroup[i] += n))
  }
  return out
}

/** 23%, 23,4%. Không làm tròn thành 0% hay 100% khi chưa phải. */
export function percent(t: { flagged: number; total: number }): string {
  if (!t.total || !t.flagged) return '0%'
  if (t.flagged === t.total) return '100%'
  const v = Math.min(99.9, Math.max(0.1, Math.round((t.flagged / t.total) * 1000) / 10))
  return `${String(v).replace('.', ',')}%`
}
