import { describe, expect, it } from 'vitest'
import { rules, scanText } from '../src/engine'
import { Marks, percent, sum } from '../src/engine/tally'

const ids = (t: string) => scanText(t).flatMap((c) => c.hits.map((h) => rules.luat[h.rule].id))
const groups = (t: string) => new Set(scanText(t).flatMap((c) => c.hits.map((h) => rules.luat[h.rule].nhom)))
const sents = (t: string) => scanText(t).flatMap((c) => c.sents.map((s) => c.paras[s.para].text.slice(s.start, s.end)))

describe('bảng nghiệm thu', () => {
  it.each([
    ['Hắn không chỉ khỏe mà còn liều.', 'khuon-cau'],
    ['Không phải anh sợ, mà là anh mệt.', 'khuon-cau'],
    ['Trời tối; gió nổi lên.', 'dau-cau'],
    ['Cô nhìn người đàn ông – người cô từng chờ – rồi quay đi.', 'dau-cau'],
    ['Anh chỉ còn một cách: chạy.', 'dau-cau'],
  ])('dính: %s', (t, g) => {
    expect([...groups(t)]).toEqual([g])
    expect(scanText(t)[0].sents).toHaveLength(1)
  })
  it.each([
    '– Con về rồi à?', 'Anh bảo: “Đi đi.”', 'Tàu rời ga lúc 10:30.', 'Bà từng sống ở Pa-ri.', 'Mẹ rửa bát, và bố đi ngủ.',
  ])('không dính: %s', (t) => expect(ids(t)).toEqual([]))
})

describe('biến thể khuôn câu', () => {
  it.each([
    ['Nàng không những đẹp mà còn thông minh.', 'khong-chi-ma-con'],
    ['Nàng không chỉ đẹp, còn thông minh.', 'khong-chi-ma-con'],
    ['Chẳng phải tiếng gió. Là một lời cảnh cáo.', 'khong-phai-ma-la'],
    ['Không tiếng khóc. Không lời van xin. Chỉ có im lặng.', 'khong-khong-chi'],
    ['Không tiếng khóc.\nKhông lời van xin.\nChỉ có im lặng.', 'khong-khong-chi'],
    ['Trong mắt nàng không còn sợ hãi, chỉ còn quyết tâm.', 'khong-con-chi-con'],
    ['Tưởng chừng mọi thứ đã yên. Thế nhưng hắn quay lại.', 'tuong-chung'],
    ['Hắn vừa mừng, vừa lo, lại vừa bất an.', 'vua-vua-lai-vua'],
    ['Hắn thực hiện một cái gật đầu.', 'thuc-hien-mot-cai'],
    ['Thời gian như ngừng trôi.', 'khong-khi-thoi-gian'],
    ['Tim nàng hẫng một nhịp.', 'tim-sao'],
    ['Hắn siết chặt nắm tay.', 'nam-tay-ham'],
    ['Một thứ gì đó đã đổi khác.', 'thu-gi-do'],
    ['Hắn im lặng một lát rồi mới lên tiếng.', 'im-lang-mot-lat'],
    ['Ánh mắt hai người chạm nhau.', 'anh-mat-cham-nhau'],
    ['Ngôi nhà sở hữu ba tầng.', 'so-huu'],
    ['Dưới đây là chương bạn cần.', 'loi-tro-ly'],
    ['Lão [Tên nhân vật] bước vào.', 'cho-trong'],
    ['Hắn **rất** mệt.', 'markdown'],
    ['Anh gọi đó là chuyện “nhỏ” của làng.', 'ngoac-kep-nhan'],
  ])('%s', (t, id) => expect(ids(t)).toContain(id))

  it('khuôn trải nhiều câu thì mọi câu góp vào đều dính', () => {
    const [c] = scanText('Không tiếng khóc. Không lời van xin. Chỉ có im lặng.')
    expect(new Set(c.hits.map((h) => h.sent)).size).toBe(3)
  })
  it('chữ tổ hợp và kiểu bỏ dấu khác vẫn khớp', () => {
    expect(ids('Nàng không chỉ đẹp mà còn giỏi.'.normalize('NFD'))).toContain('khong-chi-ma-con')
    expect(ids('Kỷ niệm không thể xoá nhoà.')).toContain('cuong-dieu')
  })
  it('không bắt giữa chữ có dấu', () => expect(ids('Lão khẽn khàng.')).toEqual([]))
})

describe('dấu câu', () => {
  it.each([
    '– Con về rồi à? – Mẹ hỏi. – Sao muộn thế?', '- Đi đi, - hắn nói.', 'Anh bảo:\n– Đi đi.', 'Anh quay lại nói: Đi đi.',
    'Những năm 1990–1995 đói lắm.', '“Đi đi.”', 'Ông bác sĩ X-quang cười.',
  ])('không dính: %s', (t) => expect(ids(t)).toEqual([]))
  it.each(['Hắn chờ—rồi bỏ đi.', 'Hắn chờ - rồi bỏ đi.', 'Hắn chờ -- rồi bỏ đi.'])('dính: %s', (t) =>
    expect(ids(t)).toEqual(['gach-ngang']))
})

describe('ngưỡng', () => {
  const fill = (n: number) => 'Mưa rơi mãi trên mái nhà cũ kỹ ấy suốt đêm. '.repeat(n)
  it('“, và” chỉ dính từ lần thứ tư trong 300 chữ', () => {
    const s = 'Mẹ rửa bát, và bố đi ngủ.\n'
    expect(ids(s.repeat(3))).not.toContain('phay-va')
    expect(ids(s.repeat(4)).filter((x) => x === 'phay-va')).toHaveLength(4)
  })
  it('các lần cách xa nhau thì không dính', () => {
    expect(ids(`Mẹ rửa bát, và bố đi ngủ. ${fill(12)}`.repeat(4))).not.toContain('phay-va')
  })
  it('cửa sổ trượt bắt được cụm vắt qua mốc 300 chữ', () => {
    expect(ids(`${fill(28)}${'Mẹ rửa bát, và bố đi ngủ. '.repeat(4)}`)).toContain('phay-va')
  })
  it('thoại ngắn không tính nhịp câu, câu kể cụt thì có', () => {
    expect(ids('– Ừ.\n– Đi đâu?\n– Ra chợ.\n– Lâu không?')).toEqual([])
    expect(ids('Hắn dừng lại. Im lặng. Một nhịp. Rồi hai nhịp.').filter((x) => x === 'cau-cut')).toHaveLength(4)
  })
  it('mở câu lặp đại từ và lặp chữ khác được tách riêng', () => {
    expect(ids('Hắn đứng dậy đi ra cửa. Hắn nhìn trời một lúc. Hắn quay vào nhà ngồi xuống.')).toContain('mo-dau-ten-dai-tu')
    expect(ids('Mưa trên mái nhà bên kia. Mưa trên đường làng vắng. Mưa trên vai áo mẹ tôi.')).toContain('ba-cau-cung-mo-dau')
  })
  it('“sáng hôm sau” chỉ dính khi mở từ ba chương', () => {
    const ch = (n: number) => `Chương ${n}\nSáng hôm sau, hắn ra chợ.\nHắn mua cá.\n`
    expect(ids(ch(1) + ch(2))).not.toContain('sang-hom-sau')
    expect(ids(ch(1) + ch(2) + ch(3)).filter((x) => x === 'sang-hom-sau')).toHaveLength(3)
  })
  it('khuôn kết chương chỉ xét ba câu cuối', () => {
    const end = 'Mọi chuyện chỉ vừa mới bắt đầu.'
    expect(ids(`Lan về. ${end}`)).toContain('moi-chi-bat-dau')
    expect(ids(`${end} ${fill(5)}`)).not.toContain('moi-chi-bat-dau')
  })
})

describe('tách câu', () => {
  it.each<[string, string[]]>([
    ['Hắn đi… rồi về. Trời tối.', ['Hắn đi… rồi về.', 'Trời tối.']],
    ['Hắn đi... Trời tối.', ['Hắn đi...', 'Trời tối.']],
    ['“Đi đâu?” hắn hỏi. Nàng im.', ['“Đi đâu?” hắn hỏi.', 'Nàng im.']],
    ['“Đi đâu?” Lan hỏi. Nàng im.', ['“Đi đâu?” Lan hỏi.', 'Nàng im.']],
    ['“Đi đi.” Hắn quay lưng.', ['“Đi đi.”', 'Hắn quay lưng.']],
    ['"Đi đi. Mau lên." Nam nói.', ['"Đi đi.', 'Mau lên." Nam nói.']],
    ['Hắn bảo: “Đi đi.” Rồi hắn ngồi xuống.', ['Hắn bảo: “Đi đi.”', 'Rồi hắn ngồi xuống.']],
    ['– Về à? – Mẹ hỏi. – Sao muộn thế?', ['– Về à? – Mẹ hỏi.', '– Sao muộn thế?']],
    ['Giá 3.000 đồng ở TP. Hồ Chí Minh.', ['Giá 3.000 đồng ở TP. Hồ Chí Minh.']],
    ['Hắn mua cá, rau, v.v. rồi về.', ['Hắn mua cá, rau, v.v. rồi về.']],
    ['Thật à?! Ừ.', ['Thật à?!', 'Ừ.']],
    ['Hắn đi.Trời tối.', ['Hắn đi.', 'Trời tối.']],
  ])('%s', (t, want) => expect(sents(t)).toEqual(want))
  it('tiêu đề và dấu ngắt cảnh không tính là câu', () => {
    expect(sents('Chương 1: Mưa\nTrời mưa.\n***\n* * *\noOo\n---\nTrời tạnh.')).toEqual(['Trời mưa.', 'Trời tạnh.'])
  })
})

describe('tách chương', () => {
  const titles = (t: string) => scanText(t).map((c) => c.title)
  it.each<[string, string[]]>([
    ['Chương 12\nHắn đi.\nCHƯƠNG XII\nHắn về.\nHồi 3\nHắn ngủ.', ['Chương 12', 'CHƯƠNG XII', 'Hồi 3']],
    ['Chương mười hai: Gió\nHắn đi.\n**Chương 13. Mưa**\nHắn về.', ['Chương mười hai: Gió', 'Chương 13. Mưa']],
    ['Chương 1\nGió nổi\nHắn đi.\nChương 2\nMưa rơi\nHắn về.', ['Chương 1: Gió nổi', 'Chương 2: Mưa rơi']],
    ['Tên truyện\nTác giả Nam\nChương 1\nHắn đi.', ['Chương 1']],
    ['Quyển 1\nChương 1\nHắn đi.\nQuyển 2\nChương 2\nHắn về.', ['Chương 1', 'Chương 2']],
    ['Mục lục\nChương 1\nChương 2\nChương 1\nHắn đi.\nChương 2\nHắn về.', ['Chương 1', 'Chương 2']],
    ['Hồi 3 tuổi, hắn ở quê.\nHồi ba mươi tuổi hắn lên phố.', ['Toàn bộ bản thảo']],
    ['Chương này buồn. Hắn đi.', ['Toàn bộ bản thảo']],
  ])('%s', (t, want) => expect(titles(t)).toEqual(want))
})

describe('cách tính %', () => {
  const gOf = rules.luat.map((l) => rules.nhom.findIndex((n) => n.id === l.nhom))
  it('một câu nhiều dấu hiệu tính một lần, bỏ qua rồi hoàn tác trở lại như cũ', () => {
    const chs = scanText('Chương 1\nHắn không chỉ khỏe mà còn liều; trời tối. Mẹ về.\nChương 2\nMưa. Gió. Trời tối; đêm xuống. Bố ngủ.')
    const m = new Marks(gOf, rules.nhom.length)
    const all = () => sum(chs.map((c, i) => m.tally(c, i)))
    expect(m.tally(chs[0], 0)).toMatchObject({ flagged: 1, total: 2 })
    expect(all()).toMatchObject({ total: 6 })
    const before = all().flagged
    m.setIgnored(0, 0, true)
    expect(all()).toMatchObject({ flagged: before - 1, total: 6 })
    m.setIgnored(0, 0, false)
    expect(all().flagged).toBe(before)
  })
  it('định dạng', () => {
    expect(percent({ flagged: 46, total: 200 })).toBe('23%')
    expect(percent({ flagged: 1, total: 3 })).toBe('33,3%')
    expect(percent({ flagged: 1, total: 9999 })).toBe('0,1%')
  })
})

describe('bộ luật', () => {
  it('luật nào cũng có tên, lý do, hướng sửa, nhóm hợp lệ và mã không trùng', () => {
    const g = new Set(rules.nhom.map((n) => n.id))
    for (const l of rules.luat) {
      expect(l.ten && l.lyDo && l.huongSua, l.id).toBeTruthy()
      expect(g.has(l.nhom), l.id).toBe(true)
      expect(l.mau?.length || l.phep, l.id).toBeTruthy()
    }
    expect(new Set(rules.luat.map((l) => l.id)).size).toBe(rules.luat.length)
  })
  it('không mẫu nào khớp với chuỗi rỗng hoặc câu thường', () => {
    expect(ids('Mẹ đi chợ mua hai con cá rô. Bố sửa lại cái chuồng gà ngoài vườn. Thằng Tí ngủ quên trên võng đến tận trưa.')).toEqual([])
  })
  it('400.000 chữ quét dưới 10 giây', () => {
    const para = 'Hắn đứng dậy, khẽ nhìn ra cửa và cảm thấy có điều gì đó khác lạ trong căn nhà cũ. “Đi đâu?” Lan hỏi. Trời đã tối từ lâu, gió thổi qua khe cửa nghe như tiếng ai gọi. Không ai trả lời.\n'
    const words = para.trim().split(/\s+/).length
    let t = ''
    for (let i = 0; i < 80; i++) t += `Chương ${i + 1}\n${para.repeat(Math.ceil(5000 / words))}`
    const s = performance.now()
    scanText(t)
    const ms = performance.now() - s
    console.log(`400.000 chữ: ${Math.round(ms)} ms`)
    expect(ms).toBeLessThan(10000)
  }, 60000)
})
