import { scanText } from '../engine'
import { countWords } from '../engine/text'
import type { Job } from '../worker'
import { h, num } from './dom'
import { paragraph } from './paragraph'
import { PREVIEW, SAMPLE } from './sample'
import { Result } from './state'

export interface InputView { el: HTMLElement; fail: (msg: string) => void }

export function inputView(start: (job: Job, name: string) => void): InputView {
  const error = h('p', { className: 'error', role: 'alert', hidden: true })
  const count = h('span', { className: 'muted' }, 'Chưa có chữ nào')
  const area = h('textarea', {
    id: 'ban-thao', spellcheck: false, placeholder: 'Dán một đoạn, một chương hoặc cả truyện vào đây',
    'aria-describedby': 'loi', autocomplete: 'off',
  })
  error.id = 'loi'
  const go = h('button', { className: 'btn main', type: 'button', onclick: () => submit() }, 'Quét bản thảo')
  let timer = 0
  // Ô nhập phải dàn trang toàn bộ chữ nên rất chậm với cả bộ truyện. Bản dán dài được giữ riêng.
  let held = ''
  const heldText = h('p')
  const heldBox = h('div', { className: 'held', hidden: true }, heldText,
    h('button', { type: 'button', className: 'btn small', onclick: () => { hold(''); area.focus() } }, 'Bỏ chữ này, dán lại'))
  const hold = (t: string) => {
    held = t
    heldBox.hidden = !t
    area.hidden = !!t
    if (t) { area.value = ''; heldText.textContent = `Đã nhận bản dán dài, mở đầu bằng “${t.trim().slice(0, 160).replace(/\s+/g, ' ')}…”` }
    refresh()
  }
  area.addEventListener('paste', (e) => {
    const t = e.clipboardData?.getData('text/plain') ?? ''
    if (t.length < 150000) return
    e.preventDefault()
    error.hidden = true
    hold(area.value.slice(0, area.selectionStart) + t + area.value.slice(area.selectionEnd))
  })
  area.addEventListener('input', () => {
    error.hidden = true
    clearTimeout(timer)
    timer = window.setTimeout(refresh, 150)
  })
  const refresh = () => {
    const n = countWords(held || area.value)
    count.textContent = n ? `${num(n)} chữ` : 'Chưa có chữ nào'
  }
  const fail = (msg: string) => { error.textContent = msg; error.hidden = false; error.scrollIntoView({ block: 'nearest' }) }
  const submit = () => {
    if (!(held || area.value).trim()) { fail('Chưa có chữ nào để quét. Dán bản thảo vào ô này hoặc chọn file .docx.'); area.focus(); return }
    start({ text: held || area.value }, 'Chữ đã dán')
  }
  const take = async (files: FileList | null | undefined) => {
    if (!files?.length) return
    if (files.length > 1) { fail('Mỗi lần chỉ quét được một file. Gộp các chương vào một file .docx rồi thả lại.'); return }
    try {
      const f = files[0] // giữ lại, vì ô chọn file được xóa ngay sau đó
      start({ file: await f.arrayBuffer() }, f.name)
    } catch {
      fail('Trình duyệt không đọc được file này. Kiểm tra file còn trong máy rồi chọn lại.')
    }
  }
  const picker = h('input', {
    type: 'file', id: 'chon-file', className: 'sr', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    onchange: () => { void take(picker.files); picker.value = '' },
  })

  const pv = new Result(scanText(PREVIEW))
  const vis = pv.visible(0)
  const demo = h('div', { className: 'sheet demo', 'aria-label': 'Ví dụ kết quả' },
    ...pv.chapters[0].paras.map((_, i) => paragraph(pv, 0, i, vis, null, false)))

  const el = h('main', { className: 'input' },
    h('div', { className: 'lead' },
      h('h1', null, 'Soi dấu hiệu văn AI trong bản thảo'),
      h('p', null, 'Đưa truyện vào để biết bao nhiêu câu dính, dính ở đâu, vì sao và nên sửa theo hướng nào. Web chỉ xét câu chữ, không kết luận ai viết.')),
    h('section', { className: 'drop' },
      h('div', { className: 'cap' }, h('label', { for: 'ban-thao' }, 'Bản thảo'), count), area, heldBox, error,
      h('div', { className: 'bar' }, go,
        h('label', { className: 'btn', for: 'chon-file' }, 'Chọn file .docx'), picker,
        h('button', { className: 'btn quiet', type: 'button', onclick: () => { hold(''); area.value = SAMPLE; refresh(); error.hidden = true; start({ text: SAMPLE }, 'Truyện mẫu') } }, 'Thử với truyện mẫu')),
      h('p', { className: 'muted' }, 'Có thể thả file .docx vào bất cứ đâu trên trang. Bản thảo được quét ngay trong trình duyệt và không gửi đi đâu.')),
    h('section', { className: 'example' }, h('h2', null, 'Kết quả trông như thế này'), demo))

  let depth = 0
  const hasFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
  addEventListener('dragenter', (e) => { if (hasFile(e) && el.isConnected) { depth++; el.classList.add('over') } })
  addEventListener('dragleave', () => { if (depth && --depth <= 0) el.classList.remove('over') })
  addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault() })
  addEventListener('drop', (e) => {
    if (!hasFile(e)) return
    e.preventDefault()
    depth = 0
    el.classList.remove('over')
    if (el.isConnected) void take(e.dataTransfer?.files)
  })
  return { el, fail }
}
