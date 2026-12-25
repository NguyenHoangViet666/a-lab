import { strFromU8, unzipSync } from 'fflate'
import type { RawPara } from './types'

export class FileError extends Error {}

const MSG = {
  empty: 'File này trống. Chọn file khác hoặc dán chữ vào ô bên trên.',
  notDocx: 'File này không phải .docx. Mở nó bằng Word hoặc Google Docs, lưu thành .docx rồi thả lại, hoặc dán chữ vào ô bên trên.',
  oldDoc: 'File này là .doc đời cũ hoặc đang đặt mật khẩu. Mở bằng Word, bỏ mật khẩu, lưu thành .docx rồi thả lại.',
  broken: 'File .docx này bị hỏng nên không đọc được. Thử mở bằng Word rồi lưu thành bản mới.',
  noText: 'File .docx này không có chữ nào. Nếu bản thảo nằm trong ảnh chụp, web chưa đọc được.',
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] !== '#') return ENT[e] ?? m
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
  })
const attr = (tag: string, name: string) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)
  return m ? decode(m[1] ?? m[2]) : undefined
}

/** styleId → cấp Heading, theo outlineLvl, tên kiểu, hoặc kiểu cha. */
function headingStyles(xml: string): Map<string, number> {
  const own = new Map<string, { level?: number; base?: string }>()
  for (const m of xml.matchAll(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g)) {
    const id = attr(m[0].slice(0, m[0].indexOf('>') + 1), 'w:styleId')
    if (!id) continue
    const name = /<w:name\b[^>]*>/.exec(m[0])
    const lvl = /<w:outlineLvl\b[^>]*>/.exec(m[0])
    const base = /<w:basedOn\b[^>]*>/.exec(m[0])
    const named = /^heading (\d)$/i.exec(name ? attr(name[0], 'w:val') ?? '' : '')
    const n = named ? +named[1] : lvl ? +(attr(lvl[0], 'w:val') ?? 9) + 1 : undefined
    own.set(id, { level: n && n <= 9 ? n : undefined, base: base ? attr(base[0], 'w:val') : undefined })
  }
  const out = new Map<string, number>()
  for (const id of own.keys()) {
    let cur: string | undefined = id
    for (let hop = 0; cur && hop < 10; hop++) {
      const s = own.get(cur)
      if (s?.level) { out.set(id, s.level); break }
      cur = s?.base
    }
  }
  return out
}

/** Word hay tự đổi "- " đầu dòng thoại thành danh sách. Tìm các danh sách dùng dấu gạch. */
function dashLists(xml: string): Set<string> {
  const abs = new Set<string>()
  for (const m of xml.matchAll(/<w:abstractNum\b[^>]*>[\s\S]*?<\/w:abstractNum>/g)) {
    const text = /<w:lvlText\b[^>]*>/.exec(m[0])
    const id = attr(m[0].slice(0, m[0].indexOf('>') + 1), 'w:abstractNumId')
    if (id && text && /^[-–—―]$/.test(attr(text[0], 'w:val') ?? '')) abs.add(id)
  }
  const out = new Set<string>()
  for (const m of xml.matchAll(/<w:num\b[^>]*>[\s\S]*?<\/w:num>/g)) {
    const a = /<w:abstractNumId\b[^>]*>/.exec(m[0])
    const id = attr(m[0].slice(0, m[0].indexOf('>') + 1), 'w:numId')
    if (id && a && abs.has(attr(a[0], 'w:val') ?? '')) out.add(id)
  }
  return out
}

function readBody(xml: string, styles: Map<string, number>, dashes: Set<string>): RawPara[] {
  const out: RawPara[] = []
  interface P { text: string; heading?: number; dash?: boolean }
  const stack: P[] = []
  let skip = 0 // chữ đã xóa khi bật theo dõi thay đổi, bản sao dự phòng của hộp chữ
  let inText = false
  const re = /<(\/?)(w:p|w:t|w:tab|w:br|w:cr|w:pStyle|w:outlineLvl|w:numId|w:noBreakHyphen|w:moveFrom|w:del|mc:Fallback)(?=[\s/>])([^>]*)>|<[^>]*>|([^<]+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) {
    const cur = stack[stack.length - 1]
    if (m[4] !== undefined) { if (inText && !skip && cur) cur.text += decode(m[4]); continue }
    const name = m[2]
    if (!name) continue
    const end = m[1] === '/'
    const self = m[3].endsWith('/')
    if (name === 'mc:Fallback' || name === 'w:del' || name === 'w:moveFrom') { if (!self) skip += end ? -1 : 1; continue }
    if (skip) continue
    if (name === 'w:p') {
      if (self) continue
      if (!end) { stack.push({ text: '' }); continue }
      const p = stack.pop()
      if (p?.text.trim()) out.push({ text: (p.dash ? '– ' : '') + p.text, heading: p.heading })
    } else if (name === 'w:t') inText = !end && !self
    else if (!cur || end) continue
    else if (name === 'w:tab') cur.text += ' '
    else if (name === 'w:noBreakHyphen') cur.text += '-'
    else if (name === 'w:br' || name === 'w:cr') cur.text += '\n'
    else {
      const val = attr(m[0], 'w:val') ?? ''
      if (name === 'w:pStyle') cur.heading ??= styles.get(val)
      else if (name === 'w:outlineLvl') { if (+val < 9) cur.heading = +val + 1 }
      else if (dashes.has(val)) cur.dash = true
    }
  }
  return out
}

export function readDocx(bytes: Uint8Array): RawPara[] {
  if (!bytes.length) throw new FileError(MSG.empty)
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new FileError(MSG.oldDoc)
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new FileError(MSG.notDocx)
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, { filter: (f) => /^word\/(document|styles|numbering)\d*\.xml$/.test(f.name) && f.originalSize < 3e8 })
  } catch {
    throw new FileError(MSG.broken)
  }
  const pick = (n: string) => {
    const k = Object.keys(files).find((f) => new RegExp(`^word/${n}\\d*\\.xml$`).test(f))
    return k ? strFromU8(files[k]) : ''
  }
  const doc = pick('document')
  if (!doc) throw new FileError(MSG.notDocx)
  if (!/<w:body[\s>]/.test(doc) || !/<\/w:body>/.test(doc)) throw new FileError(MSG.broken)
  const paras = readBody(doc, headingStyles(pick('styles')), dashLists(pick('numbering')))
  if (!paras.length) throw new FileError(MSG.noText)
  return paras
}
