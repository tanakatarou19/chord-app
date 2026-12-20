// コードの自動仮配置：コード解析の結果（いつ何のコードか）と、歌詞の各行の開始時間から、
// 歌詞の上の「何文字目」にコードを置くかを決める。置き場所は、行ID＋文字位置で持つ（画面の座標では持たない）。
//
// 考え方：
//  ・各行の「歌っている時間」を、行の開始から次の行の開始までのうち、文字数に見合う長さだけと考える。
//  ・その間にコードが変わった時刻を、行の中の割合に直して、文字位置にする（例：行の半分で変わったなら、真ん中の文字）。
//  ・行の頭では、そのとき鳴っているコードを、前の行から変わっているとき（またはセクションの先頭）だけ置く。
//  ・歌詞のない時間（イントロ・間奏）のコードは、置く行がないので置かない。

import type { ChordPlacement, ChordSegmentData, LyricLine } from '../data/types'
import { NO_CHORD_LABEL } from '../chords/chordNames'
import { LOW_CONFIDENCE } from '../chords/segmentsEdit'

export interface PlaceInput {
  lines: LyricLine[]
  starts: Map<string, number> // 歌詞の行ID → 開始秒
  segments: ChordSegmentData[]
  duration: number
  headEveryLine: boolean // 行の頭に、毎回コードを書くか
}

export interface PlaceResult {
  placements: ChordPlacement[]
  linesWithoutTime: number // 時間が分からず、置けなかった行の数
}

function isChord(label: string) {
  return label !== NO_CHORD_LABEL && label !== '?'
}

function chordAt(segments: ChordSegmentData[], t: number): ChordSegmentData | null {
  const seg = segments.find((s) => s.start <= t && t < s.end)
  return seg && isChord(seg.label) ? seg : null
}

function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return 0.3
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

let counter = 0
function newPlacementId() {
  counter += 1
  return `pa-${Date.now().toString(36)}-${counter}`
}

export function placeChords(input: PlaceInput): PlaceResult {
  const { lines, starts, segments, duration, headEveryLine } = input
  const result: ChordPlacement[] = []

  // 何行目が「セクションの先頭」か
  const isHead = new Set<string>()
  let afterHeading = true
  for (const l of lines) {
    if (l.kind === 'section') afterHeading = true
    else if (l.kind === 'lyric') {
      if (afterHeading) isHead.add(l.id)
      afterHeading = false
    }
  }

  const lyric = lines.filter((l) => l.kind === 'lyric')
  const timed = lyric.filter((l) => starts.has(l.id))
  const linesWithoutTime = lyric.length - timed.length
  if (timed.length === 0 || segments.length === 0) return { placements: result, linesWithoutTime }

  // 各行の、次の行の開始までの時間
  const spans: number[] = timed.map((l, i) => {
    const next = timed[i + 1]
    const t = starts.get(l.id)!
    return next ? starts.get(next.id)! - t : Math.max(0, Math.min(duration, t + 6) - t)
  })
  const rates = timed
    .map((l, i) => spans[i] / Math.max(1, Array.from(l.text).length))
    .filter((r, i) => spans[i] > 0.5 && Number.isFinite(r))
  const rate = timed.length >= 3 ? quantile(rates, 0.25) : quantile(rates, 0.5) // 1文字あたり、速く歌っている行の秒数

  let lastLabel: string | null = null
  timed.forEach((line, i) => {
    const chars = Array.from(line.text).length
    if (chars === 0) return
    const start = starts.get(line.id)!
    const span = spans[i]
    const sung = span > 0 ? Math.min(span, Math.max(2, chars * rate * 1.5)) : 2
    let lastOffset = -1
    const put = (offset: number, seg: ChordSegmentData) => {
      const off = Math.max(offset, lastOffset + 1)
      if (off > chars - 1) return // 置ける文字がない
      lastOffset = off
      lastLabel = seg.label
      result.push({
        id: newPlacementId(),
        lineId: line.id,
        offset: off,
        chord: seg.label,
        time: Math.round(Math.max(seg.start, start) * 100) / 100,
        source: 'auto',
        uncertain: !seg.edited && seg.confidence !== null && seg.confidence < LOW_CONFIDENCE,
      })
    }

    // 行の頭のコード
    const head = chordAt(segments, start + 0.3)
    if (head && (headEveryLine || isHead.has(line.id) || head.label !== lastLabel)) put(0, head)
    else if (head) lastLabel = head.label

    // 行の途中で変わるコード
    for (const seg of segments) {
      if (!isChord(seg.label)) continue
      if (seg.start <= start + 0.3 || seg.start > start + sung) continue
      if (seg.label === lastLabel) continue
      put(Math.round(((seg.start - start) / sung) * chars), seg)
    }
  })
  return { placements: result, linesWithoutTime }
}

// 自動で置いたコードだけを入れ替える（手で置いた・直したコードは残す）
export function mergePlacements(existing: ChordPlacement[], auto: ChordPlacement[]): ChordPlacement[] {
  return [...existing.filter((p) => p.source !== 'auto'), ...auto]
}
