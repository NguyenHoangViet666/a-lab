import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { scanParas } from '../src/engine'
import { readDocx } from '../src/engine/docx'

const p = (t: string, pr = '') => `<w:p>${pr && `<w:pPr>${pr}</w:pPr>`}<w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`
const make = (body: string) =>
  zipSync({
    'word/document.xml': strToU8(`<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`),
    'word/styles.xml': strToU8(
      '<w:styles><w:style w:type="paragraph" w:styleId="u1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="u2"><w:name w:val="heading 2"/></w:style><w:style w:styleId="Rieng"><w:name w:val="Tên chương"/><w:basedOn w:val="u1"/></w:style></w:styles>'),
    'word/numbering.xml': strToU8(
      '<w:numbering><w:abstractNum w:abstractNumId="3"><w:lvl w:ilvl="0"><w:lvlText w:val="-"/></w:lvl></w:abstractNum><w:num w:numId="7"><w:abstractNumId w:val="3"/></w:num></w:numbering>'),
  })
const H1 = '<w:pStyle w:val="u1"/>'
const H2 = '<w:pStyle w:val="u2"/>'
const titles = (b: string) => scanParas(readDocx(make(b))).map((c) => c.title)

describe('.docx', () => {
  it('tách chương theo Heading, kể cả tên chương không có chữ “Chương”', () => {
    expect(titles(p('Gió', H1) + p('Hắn đi.') + p('Mưa', H1) + p('Hắn về.') + p('Nắng', '<w:pStyle w:val="Rieng"/>') + p('Hắn ngủ.'))).toEqual(['Gió', 'Mưa', 'Nắng'])
  })
  it('Heading 1 là tên truyện, Heading 2 là chương', () => {
    expect(titles(p('Tên truyện', H1) + p('Chương 1', H2) + p('Hắn đi.') + p('Ngoại truyện nhỏ', H2) + p('Hắn về.'))).toEqual(['Chương 1', 'Ngoại truyện nhỏ'])
    expect(titles(p('Tên truyện', H1) + p('Gió', H2) + p('Hắn đi.') + p('Mưa', H2) + p('Hắn về.'))).toEqual(['Gió', 'Mưa'])
  })
  it('không có Heading thì dựa vào dòng “Chương N”', () => {
    const b = Array.from({ length: 40 }, (_, i) => p(`Chương ${i + 1}`) + p('Hắn đi.')).join('')
    expect(titles(b)).toHaveLength(40)
  })
  it('giữ thoại bị Word đổi thành danh sách, bỏ chữ đã xóa, giải mã ký tự', () => {
    const raw = readDocx(make(p('Về rồi à?', '<w:numPr><w:numId w:val="7"/></w:numPr>') +
      '<w:p><w:r><w:t>Mẹ &amp; bố</w:t></w:r><w:del><w:r><w:t>cũ</w:t></w:r></w:del><w:r><w:br/><w:t>về.</w:t></w:r></w:p>'))
    expect(raw.map((r) => r.text)).toEqual(['– Về rồi à?', 'Mẹ & bố\nvề.'])
  })
  it.each<[string, Uint8Array, RegExp]>([
    ['trống', new Uint8Array(), /trống/],
    ['không phải docx', strToU8('xin chào'), /không phải \.docx/],
    ['zip khác', zipSync({ 'a.txt': strToU8('a') }), /không phải \.docx/],
    ['.doc cũ', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), /\.doc đời cũ/],
    ['cắt cụt', make(p('Hắn đi.')).slice(0, 200), /hỏng/],
    ['không chữ', make('<w:p/>'), /không có chữ/],
  ])('báo lỗi: %s', (_, b, re) => expect(() => readDocx(b)).toThrow(re))
})
