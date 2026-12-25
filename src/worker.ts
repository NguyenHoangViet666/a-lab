import { scanParas } from './engine'
import { FileError, readDocx } from './engine/docx'
import { textToParas } from './engine/split'
import type { Chapter } from './engine/types'

export type Job = { text: string } | { file: ArrayBuffer }
export type Report =
  | { type: 'total'; n: number }
  | { type: 'chapter'; i: number; c: Chapter }
  | { type: 'done' }
  | { type: 'error'; message: string }

export function run(job: Job, post: (r: Report) => void) {
  try {
    const raw = 'text' in job ? textToParas(job.text) : readDocx(new Uint8Array(job.file))
    let n = 0
    scanParas(raw, {
      total: (t) => post({ type: 'total', n: (n = t) }),
      chapter: (i, c) => post({ type: 'chapter', i, c }),
    })
    post(n ? { type: 'done' } : { type: 'error', message: 'Bản thảo chưa có câu nào để quét. Kiểm tra lại phần chữ vừa đưa vào.' })
  } catch (e) {
    post({
      type: 'error',
      message: e instanceof FileError ? e.message : 'Quét bị dừng giữa chừng. Tải lại trang rồi thử lại, hoặc chia bản thảo thành file nhỏ hơn.',
    })
  }
}

if (typeof document === 'undefined') {
  self.onmessage = (e: MessageEvent<Job>) => run(e.data, (r) => self.postMessage(r))
}
