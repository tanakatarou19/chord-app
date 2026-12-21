// コードの配置の編集（移動・追加・名前変更・削除）。置き場所は「行ID＋行の中の文字位置」で持つ。
// 手で触ったコードは「手で置いたコード」（source: 'manual'）になり、自動配置のやり直しでは消えない。

import type { ChordPlacement, LyricLine } from '../data/types'

let counter = 0
export function newPlacementId(): string {
  counter += 1
  return `pm-${Date.now().toString(36)}-${counter}`
}

function charCount(line: LyricLine | undefined): number {
  return line && line.kind === 'lyric' ? Array.from(line.text).length : 0
}

// 目的の文字位置にすでに別のコードがあるときは、一番近い空いた位置にずらす（置けなければ null）
export function resolveOffset(
  placements: ChordPlacement[],
  lines: LyricLine[],
  lineId: string,
  wanted: number,
  ignoreId?: string,
): number | null {
  const n = charCount(lines.find((l) => l.id === lineId))
  if (n === 0) return null
  const taken = new Set(placements.filter((p) => p.lineId === lineId && p.id !== ignoreId).map((p) => p.offset))
  const start = Math.min(Math.max(0, wanted), n - 1)
  for (let d = 0; d < n; d++) {
    for (const off of d === 0 ? [start] : [start + d, start - d]) {
      if (off >= 0 && off < n && !taken.has(off)) return off
    }
  }
  return null
}

function touched(p: ChordPlacement): ChordPlacement {
  // 手で触ったコードは「手で置いたコード」にする。音声での時間（コードが変わる時刻）は、位置を動かしても変わらないので残す
  const out: ChordPlacement = { id: p.id, lineId: p.lineId, offset: p.offset, chord: p.chord, source: 'manual' }
  if (p.time !== undefined) out.time = p.time
  if (p.uncertain) out.uncertain = true
  return out
}

export function movePlacement(
  placements: ChordPlacement[],
  lines: LyricLine[],
  id: string,
  lineId: string,
  offset: number,
): ChordPlacement[] | null {
  const off = resolveOffset(placements, lines, lineId, offset, id)
  if (off === null) return null
  return placements.map((p) => (p.id === id ? { ...touched(p), lineId, offset: off } : p))
}

export function addPlacement(
  placements: ChordPlacement[],
  lines: LyricLine[],
  lineId: string,
  offset: number,
  chord: string,
): { placements: ChordPlacement[]; id: string } | null {
  const off = resolveOffset(placements, lines, lineId, offset)
  if (off === null) return null
  const id = newPlacementId()
  return { placements: [...placements, { id, lineId, offset: off, chord, source: 'manual' }], id }
}

export function renamePlacement(placements: ChordPlacement[], id: string, chord: string): ChordPlacement[] {
  return placements.map((p) => (p.id === id ? { ...touched(p), chord, uncertain: undefined } : p))
}

export function deletePlacement(placements: ChordPlacement[], id: string): ChordPlacement[] {
  return placements.filter((p) => p.id !== id)
}

// 1文字ぶん左右にずらす（行の端では動かない）。空いていない位置は飛び越えない
export function nudgePlacement(
  placements: ChordPlacement[],
  lines: LyricLine[],
  id: string,
  dir: -1 | 1,
): ChordPlacement[] | null {
  const p = placements.find((x) => x.id === id)
  if (!p) return null
  const target = p.offset + dir
  const n = charCount(lines.find((l) => l.id === p.lineId))
  if (target < 0 || target >= n) return null
  if (placements.some((x) => x.id !== id && x.lineId === p.lineId && x.offset === target)) return null
  return placements.map((x) => (x.id === id ? { ...touched(x), offset: target } : x))
}
