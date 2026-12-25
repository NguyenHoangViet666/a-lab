// Quét nhiều file chữ và in tần suất từng luật, dùng khi chỉnh ngưỡng.
// Chạy: npm run do-luat -- [--luat=ma-luat] <file.txt|file.md>...
import { readFileSync } from 'node:fs'
import { rules, scanText } from '../src/engine/index.ts'
import { Marks, percent, sum } from '../src/engine/tally.ts'

const args = process.argv.slice(2)
const show = args.find((a) => a.startsWith('--luat='))?.slice(7)
const files = args.filter((a) => !a.startsWith('--'))
const gOf = rules.luat.map((l) => rules.nhom.findIndex((n) => n.id === l.nhom))
const marks = new Marks(gOf, rules.nhom.length)
const perRule = rules.luat.map(() => 0)
const samples = rules.luat.map(() => [] as string[])
const tallies = []
for (const f of files) {
  const chs = scanText(readFileSync(f, 'utf8'))
  const t = sum(chs.map((c, i) => marks.tally(c, i)))
  tallies.push(t)
  for (const c of chs) for (const h of c.hits) {
    perRule[h.rule]++
    const s = c.sents[h.sent]
    const p = c.paras[s.para].text
    samples[h.rule].push(`[${h.spans.map(([a, b]) => p.slice(a, b)).join(' | ')}] ${p.slice(s.start, s.end)}`)
  }
}
const all = sum(tallies)
if (show) {
  const i = rules.luat.findIndex((l) => l.id === show)
  const step = Math.max(1, Math.floor(samples[i].length / 25))
  console.log(samples[i].filter((_, k) => k % step === 0).slice(0, 25).map((s) => s.slice(0, 260)).join('\n'))
} else {
  const each = tallies.map((t) => (t.flagged / t.total) * 100).sort((a, b) => a - b)
  console.log(`${files.length} file, ${all.total} câu, dính ${percent(all)}. Thấp nhất ${each[0]?.toFixed(1)}, giữa ${each[each.length >> 1]?.toFixed(1)}, cao nhất ${each.at(-1)?.toFixed(1)}`)
  rules.nhom.forEach((n, i) => console.log(`  ${n.ten}: ${percent({ flagged: all.byGroup[i], total: all.total })}`))
  perRule.map((n, i) => [n, rules.luat[i].id] as const).filter(([n]) => n).sort((a, b) => b[0] - a[0])
    .forEach(([n, id]) => console.log(`${String(n).padStart(6)} ${((n / all.total) * 100).toFixed(2).padStart(6)}%  ${id}`))
}
