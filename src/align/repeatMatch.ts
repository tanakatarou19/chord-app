// 繰り返しのセクション（Verse・Chorus など）の先頭を、コード進行の一致で自動で探す
//
// 考え方：1回目の先頭の時間が分かっていれば、2回目以降は「同じコード進行が始まる場所」を探せばよい。
// 現在の推定位置の近く（±SEARCH秒）で、コードの並びがいちばん一致する場所を選ぶ。

import { estimateAlignment, type SegmentLike } from './estimate'
import type { LyricLine } from '../data/types'

const DT = 0.1
const SEARCH = 10 // 現在の推定位置から、前後に探す秒数
const WINDOW = 12 // 比べる長さ（秒）
const MIN_SCORE = 0.55 // これ未満の一致なら採用しない
const AMBIGUITY = 0.06 // 2番目に良い場所との差がこれ未満なら、決められないので採用しない

// 見出しの種類を表す名前（"Verse 1" と "Verse 2" は同じ種類、"Last Chorus" は Chorus の仲間）
export function sectionKey(heading: string): string {
  let s = heading.toLowerCase().replace(/[0-9０-９\s\-_()（）]/g, '')
  s = s.replace(/^(last|final|2nd|1st|ラスト|最後の)/, '')
  s = s.replace(/^(サビ|さび)$/, 'chorus')
  return s
}

function simpleLabel(label: string): string {
  const m = /^([A-G][#b]?)(m(?!aj))?/.exec(label)
  return m ? m[1] + (m[2] ?? '') : label
}

// 時間を DT 刻みにした、コード名の並び
function chordTimeline(segments: SegmentLike[], duration: number): string[] {
  const n = Math.ceil(duration / DT) + 1
  const arr = new Array<string>(n).fill('N')
  for (const g of segments) {
    if (g.label === 'N.C.' || g.label === '?') continue
    const lab = simpleLabel(g.label)
    for (let i = Math.floor(g.start / DT); i < Math.min(n, Math.ceil(g.end / DT)); i++) arr[i] = lab
  }
  return arr
}

function matchScore(tl: string[], refStart: number, t: number, win: number): number {
  const a = Math.floor(refStart / DT)
  const b = Math.floor(t / DT)
  const L = Math.min(Math.floor(win / DT), tl.length - b, tl.length - a)
  if (L < 20) return 0
  let ok = 0
  for (let i = 0; i < L; i++) if (tl[a + i] === tl[b + i] && tl[a + i] !== 'N') ok++
  return ok / L
}

interface Block {
  key: string
  headId: string // セクションの最初の歌詞行
}

function blocksOf(lines: LyricLine[]): Block[] {
  const out: Block[] = []
  let key: string | null = null
  for (const l of lines) {
    if (l.kind === 'section') key = sectionKey(l.text)
    else if (l.kind === 'lyric' && key !== null) {
      out.push({ key, headId: l.id })
      key = null
    }
  }
  return out
}

export interface RepeatResult {
  found: Map<string, number> // 自動で見つけたセクション先頭（歌詞行ID → 時間）
}

// anchors：手で合わせた行。その中のセクション先頭を「お手本」にする
export function findRepeatedHeads(
  lines: LyricLine[],
  segments: SegmentLike[],
  anchors: Map<string, number>,
  duration: number,
): RepeatResult {
  const found = new Map<string, number>()
  const blocks = blocksOf(lines)
  if (segments.length === 0 || blocks.length < 2) return { found }
  const tl = chordTimeline(segments, duration)
  const known = new Map(anchors) // 手動 + 見つけた分
  const refs = new Map<string, number>() // 種類 → お手本の開始時間（いちばん早いもの）
  for (const b of blocks) {
    const t = known.get(b.headId)
    if (t !== undefined && (refs.get(b.key) === undefined || t < refs.get(b.key)!)) refs.set(b.key, t)
  }
  for (let round = 0; round < 3; round++) {
    const est = new Map(estimateAlignment({ lines, anchors: known, segments, duration }).map((e) => [e.lineId, e.start]))
    let added = 0
    for (const b of blocks) {
      if (known.has(b.headId)) continue
      const ref = refs.get(b.key)
      const guess = est.get(b.headId)
      if (ref === undefined || guess === undefined) continue
      const cands: { t: number; sc: number }[] = []
      for (let t = Math.max(0, guess - SEARCH); t <= Math.min(duration - 2, guess + SEARCH); t += DT) {
        if (Math.abs(t - ref) < 3) continue
        cands.push({ t, sc: matchScore(tl, ref, t, WINDOW) })
      }
      if (cands.length === 0) continue
      const top = cands.reduce((a, c) => (c.sc > a.sc ? c : a))
      // 3秒以上はなれた場所に、ほぼ同じ一致の場所があるなら「どちらか決められない」ので採用しない
      const rival = cands.filter((c) => Math.abs(c.t - top.t) >= 3).reduce((m, c) => Math.max(m, c.sc), 0)
      const best = top.sc
      const bestT = top.t
      if (best >= MIN_SCORE && best - rival >= AMBIGUITY) {
        const v = Math.round(bestT * 100) / 100
        known.set(b.headId, v)
        found.set(b.headId, v)
        added++
      }
    }
    if (added === 0) break
  }
  return { found }
}
