// 歌詞の時間合わせの操作（手動の時間を入れる・直す・外す → 残りを自動で再推定）

import type { AlignmentData, Song } from '../data/types'
import { estimateAlignment } from './estimate'
import { findRepeatedHeads } from './repeatMatch'

export function manualAnchors(alignment: AlignmentData | null): Map<string, number> {
  const m = new Map<string, number>()
  for (const e of alignment?.entries ?? []) if (e.source === 'manual') m.set(e.lineId, e.start)
  return m
}

export function recompute(song: Song, anchors: Map<string, number>, duration: number): AlignmentData | null {
  const lyricIds = new Set(song.lines.filter((l) => l.kind === 'lyric').map((l) => l.id))
  const kept = new Map([...anchors].filter(([id]) => lyricIds.has(id)))
  const entries = estimateAlignment({
    lines: song.lines,
    anchors: kept,
    segments: song.analysis?.segments ?? [],
    duration,
  })
  if (entries.length === 0) return null
  return { method: 'estimate-v1', updatedAt: new Date().toISOString(), durationSec: duration, entries }
}

export function setManual(song: Song, lineId: string, t: number, duration: number): AlignmentData | null {
  const a = manualAnchors(song.alignment)
  a.set(lineId, Math.min(Math.max(0, t), duration))
  return recompute(song, a, duration)
}

export function clearManual(song: Song, lineId: string, duration: number): AlignmentData | null {
  const a = manualAnchors(song.alignment)
  a.delete(lineId)
  return recompute(song, a, duration)
}

// 手で合わせた行の数
export function manualCount(alignment: AlignmentData | null): number {
  return alignment?.entries.filter((e) => e.source === 'manual').length ?? 0
}

// 繰り返しのセクション（2回目の Verse など）の先頭を、コード進行の一致で自動で合わせる。
// 見つかった行は「手で合わせた」扱いになり、あとから直せる。戻り値の found は見つかった行の数
export function autoAlignRepeats(song: Song, duration: number): { alignment: AlignmentData | null; found: number } {
  const anchors = manualAnchors(song.alignment)
  const segments = song.analysis?.segments ?? []
  const { found } = findRepeatedHeads(song.lines, segments, anchors, duration)
  for (const [id, t] of found) anchors.set(id, t)
  return { alignment: found.size > 0 ? recompute(song, anchors, duration) : song.alignment, found: found.size }
}
