/** Chuẩn hóa văn bản đầu vào: NFC, khoảng trắng lạ, ký tự vô hình. */
export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .replace(/\r\n?|\u2028|\u2029|\v|\f/g, '\n')
    .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\t]/g, ' ')
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad\u0000-\u0009\u000e-\u001f]/g, '')
}

// Kiểu bỏ dấu "hoà, thuỷ" và "hòa, thủy" phải khớp nhau.
const TONE: Record<string, string> = {}
for (const [a, b] of [
  ['oà', 'òa'], ['oá', 'óa'], ['oả', 'ỏa'], ['oã', 'õa'], ['oạ', 'ọa'],
  ['oè', 'òe'], ['oé', 'óe'], ['oẻ', 'ỏe'], ['oẽ', 'õe'], ['oẹ', 'ọe'],
  ['uỳ', 'ùy'], ['uý', 'úy'], ['uỷ', 'ủy'], ['uỹ', 'ũy'], ['uỵ', 'ụy'],
]) TONE[a] = b
const TONE_RE = /(?<!q)(?:o[àáảãạèéẻẽẹ]|u[ỳýỷỹỵ])(?!\p{L})/gu

/** Dạng để so khớp: chữ thường, thống nhất kiểu bỏ dấu. Luôn giữ nguyên độ dài. */
export function fold(s: string): string {
  let low = s.toLowerCase()
  if (low.length !== s.length) {
    low = ''
    for (let i = 0; i < s.length; i++) {
      const c = s[i].toLowerCase()
      low += c.length === 1 ? c : s[i]
    }
  }
  return low.replace(TONE_RE, (m) => TONE[m])
}

/** Đếm "chữ": đơn vị tách bằng khoảng trắng, phải có ít nhất một chữ cái hoặc chữ số. */
export function countWords(s: string): number {
  let n = 0
  for (const w of s.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(w)) n++
  return n
}

export const isLetter = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c)
export const isUpper = (c: string | undefined) => !!c && /\p{Lu}/u.test(c)
