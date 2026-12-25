import book from '../rules/rules.json'
import { Scanner } from './scan'
import { Splitter, buildChapter, splitChapters, textToParas } from './split'
import type { Chapter, RawPara, RuleBook } from './types'

export const rules = book as unknown as RuleBook
const scanner = new Scanner(rules)
const splitter = new Splitter(rules.tuVung.dongTuNoi)

export interface Progress {
  total: (n: number) => void
  chapter: (i: number, c: Chapter) => void
}

export function scanParas(raw: RawPara[], on?: Progress): Chapter[] {
  const texts = splitChapters(raw)
  on?.total(texts.length)
  const chapters = texts.map((t, i) => {
    const c = buildChapter(t, splitter)
    scanner.scan(c)
    on?.chapter(i, c)
    return c
  })
  // Luật so giữa các chương chạy sau cùng, chương nào đổi thì báo lại.
  for (const i of scanner.crossChapter(chapters)) on?.chapter(i, chapters[i])
  return chapters
}

export const scanText = (text: string) => scanParas(textToParas(text))
