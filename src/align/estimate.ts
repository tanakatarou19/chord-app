// 歌詞の各行の開始時間を推定する（軽量方式。AIでの照合ではありません）
//
// 考え方：
//  1. 歌詞の「長さ」（文字数）に比例して、曲の歌っている区間に各行を割り当てる。
//     間奏・イントロ・アウトロなどの見出し、空行は、歌詞のない時間として少し場所をあける。
//  2. 手で合わせた行（アンカー）があれば、そこを動かさず、前後の行をその間に割り振り直す。
//  3. 自動で決めた行は、近くにコードの変わり目があれば、そこにぴったり合わせる（歌い出しは小節の頭が多いため）。
//  4. 手で合わせた行から遠い行は「要確認」にする。手で1行も合わせていないときは、全部「要確認」。

import type { AlignEntry, LyricLine } from '../data/types'

export interface SegmentLike {
  start: number
  end: number
  label: string
}

export interface AlignInput {
  lines: LyricLine[]
  anchors: Map<string, number> // 手で合わせた行（行ID → 開始秒）
  segments: SegmentLike[] // コード解析の結果（なくてもよい）
  duration: number // 曲の長さ（秒）
}

const INSTRUMENTAL = /^(intro|interlude|instrumental|solo|guitar solo|outro|ending|イントロ|間奏|アウトロ|エンディング|ソロ)/i
const MIN_STEP = 0.3 // 行と行の最小の間隔（秒）
const FAR_FROM_ANCHOR = 20 // 手で合わせた行からこの秒数より遠いと「要確認」

function lyricWeight(text: string): number {
  const n = Array.from(text.replace(/[\s\u3000.,!?、。！？・…「」『』()（）"']/g, '')).length
  return Math.max(2, n)
}

export function itemWeight(line: LyricLine): number {
  if (line.kind === 'lyric') return lyricWeight(line.text)
  if (line.kind === 'section') return INSTRUMENTAL.test(line.text.trim()) ? 14 : 0
  return 3 // 空行：歌の切れ目
}

function isChord(label: string) {
  return label !== 'N.C.' && label !== '?'
}

export function sungSpan(segments: SegmentLike[], duration: number): [number, number] {
  const chords = segments.filter((s) => isChord(s.label))
  if (chords.length === 0) return [0, duration]
  const t0 = chords[0].start
  const t1 = chords[chords.length - 1].end
  return t1 - t0 > 1 ? [Math.max(0, t0), Math.min(duration, t1)] : [0, duration]
}

function median(xs: number[]): number {
  if (xs.length === 0) return 2
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

export function estimateAlignment(input: AlignInput): AlignEntry[] {
  const { lines, anchors, segments, duration } = input
  const lyric = lines.filter((l) => l.kind === 'lyric')
  if (lyric.length === 0 || !(duration > 0)) return []

  // 位置（重みの累計）
  const pos = new Map<string, number>()
  let total = 0
  for (const l of lines) {
    if (l.kind === 'lyric') pos.set(l.id, total)
    total += itemWeight(l)
  }
  if (total <= 0) return []

  // 順番どおりに増えている手動の行だけを、アンカーとして使う
  const pts: { id: string; p: number; t: number }[] = []
  for (const l of lyric) {
    const t = anchors.get(l.id)
    if (t === undefined) continue
    if (pts.length === 0 || t > pts[pts.length - 1].t + 0.05) pts.push({ id: l.id, p: pos.get(l.id)!, t })
  }

  const [s0, s1] = sungSpan(segments, duration)
  const baseRate = (s1 - s0) / total // 1単位あたりの秒数
  let timeAt: (p: number) => number
  if (pts.length === 0) {
    timeAt = (p) => s0 + p * baseRate
  } else {
    const rateBefore =
      pts.length >= 2 && pts[1].p > pts[0].p
        ? (pts[1].t - pts[0].t) / (pts[1].p - pts[0].p)
        : pts[0].p > 0 && pts[0].t > s0
          ? (pts[0].t - s0) / pts[0].p
          : baseRate
    const last = pts[pts.length - 1]
    const prev = pts[pts.length - 2]
    const rateAfter =
      prev && last.p > prev.p
        ? (last.t - prev.t) / (last.p - prev.p)
        : total > last.p && s1 > last.t
          ? (s1 - last.t) / (total - last.p)
          : baseRate
    timeAt = (p) => {
      if (p <= pts[0].p) return pts[0].t - (pts[0].p - p) * rateBefore
      if (p >= last.p) return last.t + (p - last.p) * rateAfter
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i]
        const b = pts[i + 1]
        if (p >= a.p && p <= b.p) return b.p === a.p ? a.t : a.t + ((p - a.p) / (b.p - a.p)) * (b.t - a.t)
      }
      return last.t
    }
  }

  // コードの変わり目に合わせる
  const bounds = segments.filter((s) => isChord(s.label)).map((s) => s.start)
  const tol = Math.min(1.5, Math.max(0.3, 0.4 * median(segments.filter((s) => isChord(s.label)).map((s) => s.end - s.start))))
  const snap = (t: number) => {
    let best = t
    let bd = tol
    for (const b of bounds) {
      const d = Math.abs(b - t)
      if (d <= bd) {
        bd = d
        best = b
      }
    }
    return best
  }

  const anchorIds = new Set(pts.map((x) => x.id))
  const entries: AlignEntry[] = []
  let prevT = -Infinity
  lyric.forEach((l, idx) => {
    let t: number
    let source: AlignEntry['source']
    if (anchors.has(l.id)) {
      t = anchors.get(l.id)!
      source = 'manual'
    } else {
      t = snap(timeAt(pos.get(l.id)!))
      source = 'auto'
      // 次のアンカーより後ろに行かないようにする
      const nextAnchor = lyric.slice(idx + 1).find((x) => anchorIds.has(x.id))
      if (nextAnchor) t = Math.min(t, anchors.get(nextAnchor.id)! - MIN_STEP)
      t = Math.max(t, prevT + MIN_STEP)
    }
    t = Math.min(Math.max(0, t), duration)
    prevT = Math.max(prevT, t)
    entries.push({ lineId: l.id, start: Math.round(t * 100) / 100, source, uncertain: false })
  })

  // 要確認の判定
  const anchorTimes = entries.filter((e) => e.source === 'manual').map((e) => e.start)
  for (const e of entries) {
    if (e.source === 'manual') continue
    e.uncertain = anchorTimes.length === 0 || Math.min(...anchorTimes.map((a) => Math.abs(a - e.start))) > FAR_FROM_ANCHOR
  }
  return entries
}
