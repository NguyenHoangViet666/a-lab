import './style.css'
import ScanWorker from './worker?worker&inline'
import { run, type Job, type Report } from './worker'
import type { Chapter } from './engine/types'
import { h, num } from './ui/dom'
import { inputView } from './ui/input'
import { overview } from './ui/overview'
import { reader, type Reader } from './ui/reader'
import { Result } from './ui/state'

type View = 'ban-thao' | 'tong-quan' | 'doc'
const app = document.getElementById('app')!
let result: Result | null = null
let name = ''
let reading = 0
let book: Reader | null = null
let stop: (() => void) | null = null

const stage = h('div', { className: 'stage' })
const tabs: [View, string][] = [['ban-thao', 'Bản thảo'], ['tong-quan', 'Tổng quan'], ['doc', 'Đọc']]
const links = tabs.map(([v, t]) => h('button', { type: 'button', onclick: () => show(v) }, t))
app.append(h('header', { className: 'site' }, h('b', null, 'A Lab'), h('nav', { 'aria-label': 'Các bước' }, ...links)), stage)

const input = inputView(start)

function show(v: View) {
  if (v !== 'ban-thao' && !result) v = 'ban-thao'
  stop?.()
  book = null
  if (v === 'ban-thao') stage.replaceChildren(input.el)
  else if (v === 'tong-quan') stage.replaceChildren(overview(result!, name, (ch) => { reading = ch; result!.filter = null; show('doc') }))
  else {
    book = reader(result!, reading)
    stage.replaceChildren(book.el)
    book.mounted()
  }
  document.body.dataset.view = v
  mark(v)
  if (location.hash.slice(1) !== v && !(v === 'ban-thao' && !location.hash)) history.pushState(null, '', `#${v}`)
  scrollTo(0, 0)
}
function mark(v: View | null) {
  links.forEach((b, i) => {
    b.disabled = i > 0 && !result
    if (tabs[i][0] === v) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
}
addEventListener('popstate', () => show((location.hash.slice(1) as View) || 'ban-thao'))

function start(job: Job, from: string) {
  stop?.()
  const chapters: Chapter[] = []
  let total = 0
  let done = 0
  const fill = h('i')
  const bar = h('div', { className: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Tiến độ quét' }, fill)
  const line = h('p', null, 'Đang đọc bản thảo')
  const title = h('p', { className: 'muted' })
  const view = h('main', { className: 'scan' }, h('h1', null, 'Đang quét'), bar, line, title,
    h('button', { type: 'button', className: 'btn', onclick: () => { cancel(); show('ban-thao') } }, 'Dừng quét'))
  // Bản ngắn quét xong gần như ngay, không cần nháy màn hình chờ.
  const wait = setTimeout(() => { document.body.dataset.view = 'quet'; mark(null); stage.replaceChildren(view) }, 120)
  const tick = setInterval(() => {
    if (!total) return
    const p = Math.round((done / total) * 100)
    fill.style.width = `${p}%`
    bar.setAttribute('aria-valuenow', String(p))
    line.textContent = `Xong ${num(done)} trên ${num(total)} chương`
    title.textContent = chapters[done - 1]?.title ?? ''
  }, 80)
  let worker: Worker | null = null
  let ended = false
  const cancel = () => { ended = true; clearTimeout(wait); clearInterval(tick); worker?.terminate(); stop = null }
  stop = cancel

  const on = (r: Report) => {
    if (ended) return
    if (r.type === 'total') total = r.n
    else if (r.type === 'chapter') { if (!chapters[r.i]) done++; chapters[r.i] = r.c }
    else if (r.type === 'error') { cancel(); show('ban-thao'); input.fail(r.message) }
    else { cancel(); result = new Result(chapters); name = from; reading = 0; show('tong-quan') }
  }
  const inline = () => setTimeout(() => run(job, on), 150) // trình duyệt chặn Worker thì quét ngay trên trang
  try {
    worker = new ScanWorker()
    let alive = false
    worker.onmessage = (e: MessageEvent<Report>) => { alive = true; on(e.data) }
    worker.onerror = () => {
      if (ended) return
      if (alive) on({ type: 'error', message: 'Quét bị dừng giữa chừng. Tải lại trang rồi thử lại, hoặc chia bản thảo thành file nhỏ hơn.' })
      else { worker?.terminate(); inline() }
    }
    worker.postMessage(job)
  } catch { inline() }
}

addEventListener('keydown', (e) => book?.key(e))
addEventListener('beforeunload', (e) => { if (result?.undo.length) e.preventDefault() })
show('ban-thao')
