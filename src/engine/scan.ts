import { fold, isLetter, isUpper } from './text'
import { DIALOG_DASH } from './split'
import type { Chapter, Hit, Rule, RuleBook, Sentence } from './types'

const WINDOW = 300
const CLAUSE = '[^.!?…;:\\n]{1,80}?'
const STOP = '[.!?…]+[”"’]?\\s+'

/** Đổi `mau` trong rules.json thành RegExp. Cú pháp mô tả trong README. */
export function compile(mau: string, tuVung: Record<string, string[]>): RegExp {
  const src = fold(mau)
    .replace(/<([\p{L}-]+)>/gu, (_, name: string) => {
      if (name === 'chu') return '\\p{L}+'
      if (name === 'het') return STOP
      const key = Object.keys(tuVung).find((k) => fold(k) === name)
      if (!key) throw new Error(`Không có danh sách từ <${name}>`)
      return `(?:${tuVung[key].map(fold).join('|')})`
    })
    .replace(/~/g, CLAUSE)
    .replace(/ /g, '\\s+')
  // Ranh giới cuối chỉ áp khi mẫu kết thúc bằng chữ. Ranh giới đầu kiểm ở findAll cho nhanh.
  return new RegExp(`(?:${src})(?:(?<![\\p{L}\\p{N}])|(?![\\p{L}\\p{N}]))`, 'gmu')
}

type Span = [number, number]

function findAll(re: RegExp, text: string, out: Span[]) {
  re.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const a = m.index
    if (!m[0] || (isLetter(text[a]) && isLetter(text[a - 1]))) { re.lastIndex = a + 1; continue }
    out.push([a, a + m[0].length])
  }
}

interface Ctx {
  ch: Chapter
  text: string // cả chương, đã fold
  raw: string // cả chương, nguyên chữ hoa, cùng vị trí với text
  offs: number[] // vị trí đầu mỗi đoạn
  starts: number[] // vị trí đầu mỗi câu
  wordAt: number[] // số chữ đứng trước mỗi câu
  names: Set<string>
}

function context(ch: Chapter): Ctx {
  const offs: number[] = []
  const parts: string[] = []
  let n = 0
  for (const p of ch.paras) {
    offs.push(n)
    // Tiêu đề và dấu ngắt cảnh chặn không cho mẫu vắt qua.
    const t = p.kind === 'p' ? p.text : '\u0001'
    parts.push(t)
    n += t.length + 1
  }
  const raw = parts.join('\n')
  const starts = ch.sents.map((s) => offs[s.para] + s.start)
  const wordAt: number[] = []
  let w = 0
  for (const s of ch.sents) { wordAt.push(w); w += s.words }
  const names = new Set<string>()
  for (const m of raw.matchAll(/[\p{Ll},] (\p{Lu}\p{L}*)/gu)) names.add(m[1])
  return { ch, text: fold(raw), raw, offs, starts, wordAt, names }
}

function sentAt(c: Ctx, pos: number): number {
  let lo = 0
  let hi = c.starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (c.starts[mid] <= pos) lo = mid
    else hi = mid - 1
  }
  return lo
}

const sentText = (c: Ctx, i: number) => {
  const s = c.ch.sents[i]
  return c.ch.paras[s.para].text.slice(s.start, s.end)
}

/** Vị trí chữ của một chỗ khớp, tính từ đầu chương. */
function wordPos(c: Ctx, pos: number): number {
  const i = sentAt(c, pos)
  let n = c.wordAt[i]
  for (let k = c.starts[i]; k < pos; k++) if (c.text[k] === ' ' && c.text[k + 1] !== ' ') n++
  return n
}

/* ---------- Dấu câu có ngoại lệ ---------- */

function colons(c: Ctx, speech: RegExp): Span[] {
  const out: Span[] = []
  const t = c.raw
  for (let i = t.indexOf(':'); i >= 0; i = t.indexOf(':', i + 1)) {
    if (/\d/.test(t[i - 1] ?? '') && /\d/.test(t[i + 1] ?? '')) continue // 10:30
    if (t[i + 1] === '/') continue // địa chỉ web
    let k = i + 1
    while (t[k] === ' ' || t[k] === '\n' || t[k] === '*') k++
    if ('“"«‘\'–—―-'.includes(t[k] ?? ' ')) continue // dẫn vào lời thoại
    if (isUpper(t[k]) && speech.test(c.text.slice(Math.max(0, i - 40), i))) continue // Anh bảo: Đi đi.
    out.push([i, i + 1])
  }
  return out
}

function dashes(c: Ctx): Span[] {
  const out: Span[] = []
  const re = /[–—―]|(?<= )-{1,3}(?= )|--+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(c.raw))) {
    const i = m.index
    const e = i + m[0].length
    const s = sentAt(c, i)
    const p = c.ch.paras[c.ch.sents[s].para]
    const base = c.offs[c.ch.sents[s].para]
    const before = c.raw.slice(base, i).trimEnd()
    if (/^[“"]?$/.test(before)) continue // mở đầu lời thoại
    if (/:[“"]?$/.test(before)) continue // Anh bảo: – Đi đi.
    // Trong đoạn thoại gạch ngang, dấu này ngăn lời nói với lời dẫn.
    if (/[.!?…,]$/.test(before) && DIALOG_DASH.test(p.text)) continue
    // 1990–1995, Pa–ri: gạch nối gõ nhầm thành gạch ngắn.
    if (m[0] === '–' && isLetter(c.raw[i - 1]) && isLetter(c.raw[e])) continue
    out.push([i, e])
  }
  return out
}

/* ---------- Phép đếm theo chuỗi câu ---------- */

/** Gọi `emit` cho từng dãy câu liền nhau thỏa điều kiện. Ngắt cảnh và tiêu đề luôn cắt dãy. */
function runs(c: Ctx, key: (i: number, s: Sentence) => string | null, min: number, emit: (idx: number[]) => void) {
  let cur: number[] = []
  let last: string | null = null
  const done = () => { if (cur.length >= min) emit(cur); cur = [] }
  c.ch.sents.forEach((s, i) => {
    const k = key(i, s)
    const prev = c.ch.sents[i - 1]
    const broken = !!prev && c.ch.paras.slice(prev.para + 1, s.para).some((p) => p.kind !== 'p')
    if (k === null || k !== last || broken) done()
    if (k !== null) cur.push(i)
    last = k
  })
  done()
}

const opening = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '')

/* ---------- Bộ quét ---------- */

export class Scanner {
  private compiled: { rule: Rule; index: number; res: RegExp[] }[]
  private speech: RegExp
  private pronouns: Set<string>

  constructor(public book: RuleBook) {
    this.compiled = book.luat.map((rule, index) => ({
      rule, index, res: (rule.mau ?? []).map((m) => compile(m, book.tuVung)),
    }))
    this.speech = new RegExp(`(?:^|\\s)(?:${book.tuVung.dongTuNoi.map(fold).join('|')})(?:\\s+\\p{L}+){0,3}\\s*$`, 'u')
    this.pronouns = new Set(book.tuVung.daiTu.map(fold))
  }

  /** Quét một chương, ghi vào ch.hits. */
  scan(ch: Chapter): void {
    ch.hits = []
    if (!ch.sents.length) return
    const c = context(ch)
    const map = new Map<number, Hit>()

    const mark = (sent: number, rule: number, span: Span | null, dem?: number) => {
      const key = sent * 4096 + rule
      let h = map.get(key)
      if (!h) map.set(key, (h = { sent, rule, spans: [] }))
      if (dem) h.dem = Math.max(h.dem ?? 0, dem)
      if (span) {
        const s = ch.sents[sent]
        const base = c.offs[s.para]
        const a = Math.max(span[0] - base, s.start)
        const b = Math.min(span[1] - base, s.end)
        if (b > a && !h.spans.some((x) => x[0] === a && x[1] === b)) h.spans.push([a, b])
      }
    }
    /** Một chỗ khớp có thể trải qua nhiều câu, mọi câu đó đều dính. */
    const markSpan = (rule: number, sp: Span, dem?: number) => {
      const z = sentAt(c, sp[1] - 1)
      for (let i = sentAt(c, sp[0]); i <= z; i++) mark(i, rule, sp, dem)
    }

    for (const { rule, index, res } of this.compiled) {
      const min = rule.nguong ?? 3

      switch (rule.phep) {
        case 'cau-cut-lien':
          runs(c, (_, s) => (s.words > 0 && s.words < rule.muc! && this.ke(rule, s) ? 'x' : null), min,
            (ix) => ix.forEach((i) => mark(i, index, null, ix.length)))
          continue
        case 'do-dai-deu':
          runs(c, (_, s) => (this.ke(rule, s) ? 'x' : null), min, (ix) => {
            for (let a = 0; a + min <= ix.length; a++) {
              const w = ix.slice(a, a + min).map((i) => ch.sents[i].words)
              if (Math.max(...w) - Math.min(...w) <= rule.muc!) for (const i of ix.slice(a, a + min)) mark(i, index, null, min)
            }
          })
          continue
        case 'mo-dau-ten':
        case 'mo-dau-giong':
          runs(c, (i, s) => {
            if (!this.ke(rule, s)) return null
            const [w1, w2] = opening(sentText(c, i)).split(/[^\p{L}\p{N}]+/u)
            if (!w1 || !/\p{L}/u.test(w1)) return null
            const isName = this.pronouns.has(fold(w1)) || c.names.has(w1) || isUpper(w2?.[0])
            return isName === (rule.phep === 'mo-dau-ten') ? fold(w1) : null
          }, min, (ix) => ix.forEach((i) => {
            const t = sentText(c, i)
            const w = opening(t)
            const a = c.starts[i] + t.length - w.length
            mark(i, index, [a, a + /^[\p{L}\p{N}]+/u.exec(w)![0].length], ix.length)
          }))
          continue
        case 'mo-dau-mau': {
          const found: (Span | null)[] = ch.sents.map((s, i) => {
            if (!this.ke(rule, s)) return null
            const t = sentText(c, i)
            const lead = t.length - opening(t).length
            const f = fold(t.slice(lead))
            for (const re of res) {
              re.lastIndex = 0
              const m = re.exec(f)
              if (m && m.index === 0) return [c.starts[i] + lead, c.starts[i] + lead + m[0].length]
            }
            return null
          })
          runs(c, (i) => (found[i] ? 'x' : null), min, (ix) => ix.forEach((i) => mark(i, index, found[i], ix.length)))
          continue
        }
        case 'cau-hoi-lien':
          runs(c, (i, s) => (this.ke(rule, s) && /\?[”"’)]*$/.test(sentText(c, i)) ? 'x' : null), min,
            (ix) => ix.forEach((i) => mark(i, index, null, ix.length)))
          continue
        case 'nhieu-chuong':
          continue // cần biết mọi chương, làm ở crossChapter
      }

      let spans: Span[] = []
      if (rule.phep === 'hai-cham') spans = colons(c, this.speech)
      else if (rule.phep === 'gach-ngang') spans = dashes(c)
      else for (const re of res) findAll(re, c.text, spans)
      if (!spans.length) continue
      spans = this.place(rule, c, spans)
      if (rule.kieu === 'dinh-la-tinh') { for (const sp of spans) markSpan(index, sp); continue }

      // Dày mới tính: cửa sổ trượt, gộp chỗ khớp chồng nhau để không đếm hai lần.
      spans.sort((a, b) => a[0] - b[0] || b[1] - a[1])
      const uniq: Span[] = []
      for (const sp of spans) if (!uniq.length || sp[0] >= uniq[uniq.length - 1][1]) uniq.push(sp)
      if (uniq.length < min) continue
      const pos = uniq.map((sp) => wordPos(c, sp[0]))
      const width = rule.cuaSo ?? WINDOW
      let j = 0
      for (let i = 0; i < uniq.length; i++) {
        while (j < uniq.length && pos[j] - pos[i] < width) j++
        if (j - i >= min) for (let k = i; k < j; k++) markSpan(index, uniq[k], j - i)
      }
    }
    ch.hits = [...map.values()].sort((a, b) => a.sent - b.sent || a.rule - b.rule)
  }

  /** Luật chỉ tính khi một kiểu mở chương lặp ở nhiều chương. Trả về chỉ số chương có thay đổi. */
  crossChapter(chs: Chapter[]): number[] {
    const changed = new Set<number>()
    for (const { rule, index, res } of this.compiled) {
      if (rule.phep !== 'nhieu-chuong') continue
      const found: { ch: number; sent: number; span: Span }[] = []
      chs.forEach((ch, ci) => {
        const n = Math.min(rule.dauChuong ?? 2, ch.sents.length)
        for (let i = 0; i < n; i++) {
          const s = ch.sents[i]
          const t = fold(ch.paras[s.para].text.slice(s.start, s.end))
          const spans: Span[] = []
          for (const re of res) findAll(re, t, spans)
          if (spans[0]) { found.push({ ch: ci, sent: i, span: [spans[0][0] + s.start, spans[0][1] + s.start] }); break }
        }
      })
      if (found.length < (rule.nguong ?? 3)) continue
      for (const f of found) {
        const hits = chs[f.ch].hits
        hits.push({ sent: f.sent, rule: index, spans: [f.span], dem: found.length })
        hits.sort((a, b) => a.sent - b.sent || a.rule - b.rule)
        changed.add(f.ch)
      }
    }
    return [...changed]
  }

  private ke = (rule: Rule, s: Sentence) => !rule.chiLoiKe || !s.thoai

  private place(rule: Rule, c: Ctx, spans: Span[]): Span[] {
    const n = c.ch.sents.length
    return spans.filter((sp) => {
      const i = sentAt(c, sp[0])
      if (rule.chiLoiKe && c.ch.sents[i].thoai) return false
      if (rule.dauChuong && i >= rule.dauChuong) return false
      if (rule.cuoiChuong && i < n - rule.cuoiChuong) return false
      return true
    })
  }
}
