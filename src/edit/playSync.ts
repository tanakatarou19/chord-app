// 再生位置に合わせた強調表示のための計算：いま再生しているのは、どの行の、どのコードか。
// 自動配置で置いたコードは、記録された時間を使う。手で置いた・動かしたコードは、行の開始時間から文字位置に応じて見積もる。

import type { ChordPlacement, Song } from '../data/types'

export interface PlaySync {
  lineStarts: { lineId: string; start: number }[] // 開始時間の順
  chordTimes: { id: string; t: number }[] // 時間の順
}

export function buildPlaySync(song: Song): PlaySync {
  const entries = new Map((song.alignment?.entries ?? []).map((e) => [e.lineId, e.start]))
  const lyric = song.lines.filter((l) => l.kind === 'lyric')
  const lineStarts = lyric.filter((l) => entries.has(l.id)).map((l) => ({ lineId: l.id, start: entries.get(l.id)! }))

  const chordTimes: { id: string; t: number }[] = []
  const order = new Map(lyric.map((l, i) => [l.id, i]))
  const sorted = song.placements
    .filter((p) => order.has(p.lineId))
    .slice()
    .sort((a, b) => order.get(a.lineId)! - order.get(b.lineId)! || a.offset - b.offset)
  const nextStart = new Map<string, number | undefined>()
  lyric.forEach((l, i) => nextStart.set(l.id, lyric.slice(i + 1).map((x) => entries.get(x.id)).find((t) => t !== undefined)))
  const lineText = new Map(lyric.map((l) => [l.id, Array.from(l.text).length]))
  for (const p of sorted) {
    const t = estimateTime(p, entries.get(p.lineId), nextStart.get(p.lineId), lineText.get(p.lineId) ?? 1)
    if (t !== null) chordTimes.push({ id: p.id, t })
  }
  chordTimes.sort((x, y) => x.t - y.t) // 時間の順に並べる
  return { lineStarts, chordTimes }
}

function estimateTime(p: ChordPlacement, start: number | undefined, next: number | undefined, chars: number): number | null {
  if (p.time !== undefined) return p.time // 音声での時間が分かっているコード（自動配置のもの。動かしても、この時間は変わらない）
  if (start === undefined) return null
  const span = next !== undefined && next > start ? Math.min(next - start, 8) : 4
  return start + (p.offset / Math.max(1, chars)) * span
}

export function currentLineId(sync: PlaySync, t: number): string | null {
  let id: string | null = null
  for (const l of sync.lineStarts) if (l.start <= t) id = l.lineId
  return id
}

// いま強調するコードが置かれている行（コードの時間は確かなので、行の開始時間の見積もりより信頼できる）
export function lineOfPlacement(song: Song, id: string | null): string | null {
  return id ? (song.placements.find((p) => p.id === id)?.lineId ?? null) : null
}

export function currentChordId(sync: PlaySync, t: number): string | null {
  let id: string | null = null
  for (const c of sync.chordTimes) if (c.t <= t) id = c.id
  return id
}
