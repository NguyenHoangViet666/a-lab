import { countWords, fold, isUpper, normalize } from './text'
import type { Chapter, Para, RawPara, Sentence } from './types'

/* ---------- Tách câu ---------- */

const CLOSERS = '”"’»)]*_'
const ABBR = /(?:^|[\s(“"])(?:tp|th|ths|ts|pgs|gs|bs|ks|mr|mrs|ms|dr|st|jr|sr|vs|q|p|tr|\p{Lu})$/iu

export class Splitter {
  private tag: RegExp

  constructor(dongTuNoi: string[]) {
    const verbs = dongTuNoi.map((v) => fold(v).replace(/ /g, '\\s+')).join('|')
    // Lời dẫn: động từ nói nằm trong vài chữ đầu, trước dấu phẩy đầu tiên.
    this.tag = new RegExp(`^(?:[^\\s,.!?…]+\\s+){0,5}?(?:${verbs})(?![\\p{L}\\p{N}])`, 'u')
  }

  private isTag(rest: string): boolean {
    const m = this.tag.exec(fold(rest.slice(0, 80)))
    return !!m && !/(?:^|\s)(?:không|chẳng|chưa|chả|đừng)\s/u.test(m[0])
  }

  sentences(text: string, para: number, out: Sentence[]): number {
    const before = out.length
    const dashPara = DIALOG_DASH.test(text)
    let start = 0
    let open = false // đang ở trong ngoặc kép
    let openAtStart = false
    let i = 0
    const push = (end: number) => {
      let a = start
      while (a < end && text[a] === ' ') a++
      let b = end
      while (b > a && text[b - 1] === ' ') b--
      const s = text.slice(a, b)
      if (/[\p{L}\p{N}]/u.test(s) || /[…?!]|\.\.\./.test(s)) {
        out.push({
          para, start: a, end: b, words: countWords(s),
          thoai: dashPara || openAtStart || /^[“"«]/.test(s),
        })
      }
      start = end
      openAtStart = open
    }
    while (i < text.length) {
      const c = text[i]
      if (c === '“' || c === '«') open = true
      else if (c === '”' || c === '»') open = false
      else if (c === '"') open = !open
      if (c !== '.' && c !== '!' && c !== '?' && c !== '…') { i++; continue }

      let j = i
      while (j < text.length && '.!?…'.includes(text[j])) j++
      const mark = text.slice(i, j)
      let closed = false
      while (j < text.length && CLOSERS.includes(text[j])) {
        const q = text[j]
        if (q === '"') { if (!open) break; open = false; closed = true }
        else if (q === '”' || q === '»') { open = false; closed = true }
        j++
      }
      if (j >= text.length) break

      const spaced = text[j] === ' '
      let k = j
      while (text[k] === ' ') k++
      const next = text[k]
      const dash = next !== undefined && '-–—―'.includes(next)
      const soft = mark.includes('…') || /^\.{2,}$/.test(mark)
      let cut: boolean
      if (!spaced && !closed) {
        // "3.000", "TP.HCM", "v.v" hoặc thiếu dấu cách sau chấm.
        cut = isUpper(next) && /\p{Ll}{2}$/u.test(text.slice(0, i)) && !ABBR.test(text.slice(0, i))
      } else if (dash) {
        const rest = text.slice(k + 1).trimStart()
        cut = !this.isTag(rest)
      } else {
        // Bỏ qua dấu mở để nhìn chữ thật phía sau.
        let u = k
        while (u < text.length && !/[\p{L}\p{N}]/u.test(text[u])) u++
        const lower = text[u] !== undefined && /\p{Ll}/u.test(text[u])
        const opensQuote = next !== undefined && '“"«'.includes(next)
        if (closed) cut = opensQuote || (!lower && !this.isTag(text.slice(k)))
        else if (mark === '.') cut = !ABBR.test(text.slice(0, i)) && !(lower && /v\.v$/i.test(text.slice(0, i)))
        else cut = !lower || (!soft && opensQuote)
      }
      if (cut) push(j)
      i = j
    }
    push(text.length)
    return out.length - before
  }
}

/** Đoạn thoại mở đầu bằng gạch ngang. */
export const DIALOG_DASH = /^\s*[“"]?\s*[-–—―]{1,3}\s*(?=[^\s\-–—―])/u

/* ---------- Tách chương ---------- */

const SO_CHU =
  '(?:(?:thứ\\s+)?(?:nhất|nhì|một|hai|ba|bốn|tư|năm|sáu|bảy|tám|chín|mười|mươi|mốt|lăm|trăm|linh|lẻ)(?:\\s+(?:một|hai|ba|bốn|tư|năm|sáu|bảy|tám|chín|mười|mươi|mốt|lăm|trăm|linh|lẻ))*)'
const NUMBERED = new RegExp(`^(chương|hồi|chapter|quyển|phần|tập|tiết)\\s+(?:thứ\\s+)?(\\d+|[ivxlcdm]+|${SO_CHU})(?![\\p{L}\\p{N}])(.*)$`, 'iu')
const NAMED = /^(?:(?:ngoại truyện|phiên ngoại|vĩ thanh|tự chương|tiết tử|chương (?:cuối|kết|mở đầu)|mở đầu|lời kết|đoạn kết|văn án|prologue|epilogue)(?:\s+\d+)?)(?:\s*[:.\-–—]\s*.{0,80})?$/iu

type Mark = 'chuong' | 'phan' | null

function clean(line: string): string {
  return line.replace(/^[\s#*_=~\-–—]+|[\s#*_=~]+$/g, '').replace(/[.\s]{4,}\d*$/, '')
}

function chapterMark(line: string): { mark: Mark; bare: boolean } {
  const s = clean(line)
  if (!s || s.length > 120 || countWords(s) > 18) return { mark: null, bare: false }
  if (NAMED.test(s)) return { mark: 'chuong', bare: false }
  const m = NUMBERED.exec(s)
  if (!m) return { mark: null, bare: false }
  const [, word, num, tail] = m
  if (/^[ivxlcdm]+$/i.test(num) && num !== num.toUpperCase()) return { mark: null, bare: false }
  const rest = tail.trim()
  // "Hồi 3 tuổi, hắn..." là câu văn, "Chương 3 Gió nổi" là tiêu đề.
  if (rest && !/^[:.\-–—|,(\[“"]/.test(rest) && !isUpper(rest[0])) return { mark: null, bare: false }
  if (rest.startsWith(',')) return { mark: null, bare: false }
  const chuong = /^(chương|hồi|chapter)$/iu.test(word)
  return { mark: chuong ? 'chuong' : 'phan', bare: rest.replace(/[:.\-–—]/g, '').trim() === '' }
}

/** Dòng ngắt cảnh: ***, ---, oOo, số thứ tự đứng một mình. */
function isSeparator(line: string): boolean {
  if (/^[\s~*\-–—=.]*o+[o0]*o+[\s~*\-–—=.]*$/i.test(line)) return true
  if (/\p{L}/u.test(line)) return false
  if (/[“”"]/.test(line) && /[….?!]/.test(line)) return false
  if (/^\s*[-–—]\s*[….?!]+\s*$/.test(line)) return false
  return true
}

const looksLikeTitle = (s: string) =>
  countWords(s) <= 12 && !/[.!?…,;:”"]\s*$/.test(s) && !DIALOG_DASH.test(s) && !/^[“"]/.test(s)

export function textToParas(text: string): RawPara[] {
  return normalize(text).split('\n').filter((l) => l.trim()).map((l) => ({ text: l.trim() }))
}

export interface ChapterText { title: string; paras: { kind: Para['kind']; text: string }[] }

export function splitChapters(raw: RawPara[]): ChapterText[] {
  const lines: RawPara[] = []
  for (const r of raw) {
    for (const t of normalize(r.text).split('\n')) if (t.trim()) lines.push({ text: t.trim(), heading: r.heading })
  }
  const marks = lines.map((l) => chapterMark(l.text))
  const hasChuong = marks.some((m) => m.mark === 'chuong' && !m.bare) || marks.some((m) => m.mark === 'chuong')
  const wanted: Mark = hasChuong ? 'chuong' : 'phan'

  // Cấp Heading nào chứa tiêu đề chương thì cả cấp đó là chương.
  const levels = new Set<number>()
  lines.forEach((l, i) => { if (l.heading && marks[i].mark === wanted) levels.add(l.heading) })
  if (!marks.some((m) => m.mark)) {
    const count = new Map<number, number>()
    for (const l of lines) if (l.heading) count.set(l.heading, (count.get(l.heading) ?? 0) + 1)
    const sorted = [...count].sort((a, b) => a[0] - b[0])
    const pick = sorted.find(([, n]) => n >= 2) ?? sorted[0]
    if (pick) levels.add(pick[0])
  }

  const chapters: ChapterText[] = []
  let cur: ChapterText = { title: '', paras: [] }
  let hasBody = false
  let carry: ChapterText['paras'] = []
  const flush = () => {
    if (hasBody) chapters.push(cur)
    else carry = cur.paras // tiêu đề rỗng: mục lục, "Quyển 1" đứng ngay trước "Chương 1"
  }
  const isBreak = (i: number) =>
    marks[i].mark === wanted || (!!lines[i].heading && levels.has(lines[i].heading!))

  for (let i = 0; i < lines.length; i++) {
    const { text, heading } = lines[i]
    if (isBreak(i)) {
      flush()
      let title = clean(text) || text
      cur = { title, paras: [...(hasBody ? [] : dropToc(carry)), { kind: 'h', text: title }] }
      carry = []
      hasBody = false
      const next = lines[i + 1]
      if (marks[i].bare && next && !isBreak(i + 1) && !isSeparator(next.text) && looksLikeTitle(next.text) && lines[i + 2]) {
        const sub = clean(next.text)
        cur.title = `${title.replace(/[:.\s\-–—]+$/, '')}: ${sub}`
        cur.paras.push({ kind: 'h', text: sub })
        i++
      }
      continue
    }
    if (heading || marks[i].mark) cur.paras.push({ kind: 'h', text: clean(text) || text })
    else if (isSeparator(text)) cur.paras.push({ kind: 'sep', text })
    else { cur.paras.push({ kind: 'p', text }); hasBody = true }
    // Tên truyện, tên tác giả đứng trước chương đầu không phải một chương.
    if (!cur.title && chapters.length === 0 && hasBody && i + 1 < lines.length && isBreak(i + 1)) {
      if (cur.paras.length <= 6 && cur.paras.every((p) => p.kind !== 'p' || looksLikeTitle(p.text))) {
        cur.paras.forEach((p) => { if (p.kind === 'p') p.kind = 'h' })
        hasBody = false
      }
    }
  }
  flush()
  if (chapters.length === 1 && !chapters[0].title) chapters[0].title = 'Toàn bộ bản thảo'
  else chapters.forEach((c) => { c.title ||= 'Phần trước chương đầu' })
  return chapters
}

/** Dòng mục lục bị dồn lại trước chương đầu thì bỏ, chỉ giữ tên quyển, tên truyện. */
function dropToc(paras: ChapterText['paras']): ChapterText['paras'] {
  return paras.length > 4 ? [] : paras.filter((p) => chapterMark(p.text).mark !== 'chuong')
}

export function buildChapter(c: ChapterText, splitter: Splitter): Chapter {
  const sents: Sentence[] = []
  const paras: Para[] = c.paras.map((p, i) => {
    const first = sents.length
    const count = p.kind === 'p' ? splitter.sentences(p.text, i, sents) : 0
    return { kind: p.kind, text: p.text, first, count }
  })
  return { title: c.title, paras, sents, hits: [] }
}
