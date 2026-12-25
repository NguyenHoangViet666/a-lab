import { rules } from '../engine'
import { Marks, sum, type Tally } from '../engine/tally'
import type { Chapter } from '../engine/types'

export const groupOf = rules.luat.map((l) => rules.nhom.findIndex((g) => g.id === l.nhom))
export const groupColor = (g: number) => `var(--g-${rules.nhom[g].id})`

/** Kết quả một lần quét. Nằm trong bộ nhớ của trang, đóng trang là mất. */
export class Result {
  marks = new Marks(groupOf, rules.nhom.length)
  tallies: Tally[] = []
  total!: Tally
  undo: { ch: number; sent: number; was: boolean }[] = []
  /** Đang xem riêng nhóm nào. null là xem tất cả. */
  filter: number | null = null

  constructor(public chapters: Chapter[]) { this.recount() }

  recount(ch?: number) {
    if (ch === undefined) this.tallies = this.chapters.map((c, i) => this.marks.tally(c, i))
    else this.tallies[ch] = this.marks.tally(this.chapters[ch], ch)
    this.total = sum(this.tallies)
  }

  toggleGroup(g: number) {
    if (!this.marks.off.delete(g)) this.marks.off.add(g)
    if (this.filter === g) this.filter = null
    this.recount()
  }

  setIgnored(ch: number, sent: number, on: boolean, remember = true) {
    if (remember) this.undo.push({ ch, sent, was: this.marks.isIgnored(ch, sent) })
    this.marks.setIgnored(ch, sent, on)
    this.recount(ch)
  }

  undoLast() {
    const u = this.undo.pop()
    if (u) this.setIgnored(u.ch, u.sent, u.was, false)
    return u
  }

  /** Câu được bôi trong chương, đã trừ câu bỏ qua và áp bộ lọc. */
  visible(ch: number): Map<number, number[]> {
    const m = this.marks.groupsBySentence(this.chapters[ch])
    for (const [s, gs] of m) {
      if (this.marks.isIgnored(ch, s) || (this.filter !== null && !gs.includes(this.filter))) m.delete(s)
    }
    return m
  }
}
