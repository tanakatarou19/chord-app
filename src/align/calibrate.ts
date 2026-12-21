// 手で直したコードの位置から、歌詞の各行の開始時間を合わせ直す
//
// コードの「音声での時間」は、解析で分かっています。そのコードを、歌詞の「この文字の上」に動かしたということは、
// 「この文字を歌っているとき、このコードが鳴っている」と教えてくれたことになります。
// そこから、その行の開始時間（＝コードの時間 − 行の頭からその文字までに歌う時間）を逆算して、時間合わせの手がかりにします。

import { manualAnchors } from './alignEdit'
import type { Song } from '../data/types'

export interface CalibrationResult {
  anchors: Map<string, number>
  added: number // 新しく手がかりにできた行の数
}

function quantile(xs: number[], q: number): number {
  const s = xs.slice().sort((a, b) => a - b)
  return s.length === 0 ? 0.3 : s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

// 手で直した（時間つきの）コードがあるか
export function hasCorrections(song: Song): boolean {
  return song.placements.some((p) => p.source === 'manual' && p.time !== undefined)
}

export function calibrationAnchors(song: Song): CalibrationResult {
  const lyric = song.lines.filter((l) => l.kind === 'lyric')
  const chars = new Map(lyric.map((l) => [l.id, Math.max(1, Array.from(l.text).length)]))
  const entries = new Map((song.alignment?.entries ?? []).map((e) => [e.lineId, e.start]))

  // 1文字あたりの歌う時間（速く歌っている行を基準にする）
  const rates: number[] = []
  lyric.forEach((l, i) => {
    const s = entries.get(l.id)
    const n = lyric.slice(i + 1).map((x) => entries.get(x.id)).find((t) => t !== undefined)
    if (s !== undefined && n !== undefined && n - s > 0.5) rates.push((n - s) / chars.get(l.id)!)
  })
  const rate = quantile(rates, 0.25)

  const tapped = manualAnchors(song.alignment)
  const derived = new Map<string, number>()
  const bestOffset = new Map<string, number>()
  for (const p of song.placements) {
    if (p.source !== 'manual' || p.time === undefined || !chars.has(p.lineId)) continue
    if (tapped.has(p.lineId)) continue // 手で合わせた行は、そちらを優先する
    if (bestOffset.has(p.lineId) && bestOffset.get(p.lineId)! <= p.offset) continue // 行の頭に近いコードほど、頼りになる
    bestOffset.set(p.lineId, p.offset)
    derived.set(p.lineId, Math.max(0, p.time - p.offset * rate))
  }

  // 行の順に、時間が増えているものだけを残す
  const anchors = new Map<string, number>()
  let last = -Infinity
  let added = 0
  for (const l of lyric) {
    const t = tapped.get(l.id) ?? derived.get(l.id)
    if (t === undefined || t <= last + 0.3) continue
    anchors.set(l.id, Math.round(t * 100) / 100)
    last = t
    if (!tapped.has(l.id)) added += 1
  }
  return { anchors, added }
}
