// 歌詞の行の解析・編集。コードの配置は「行ID＋文字位置」で持っているので、
// 歌詞を編集しても、変わらなかった行のIDは引き継いで、コードが不用意に外れないようにする。

import type { ChordPlacement, LyricLine } from '../data/types'
import { parseHeading } from './sections'

let idCounter = 0
export function newLineId(): string {
  idCounter += 1
  return `l${Date.now().toString(36)}${idCounter}`
}

type Row = Omit<LyricLine, 'id'>

export function parseRows(text: string): Row[] {
  const rows = text.replace(/\r\n?/g, '\n').split('\n').map((row) => row.replace(/\s+$/, ''))
  while (rows.length > 0 && rows[0].trim() === '') rows.shift()
  while (rows.length > 0 && rows[rows.length - 1].trim() === '') rows.pop()
  return rows.map((row): Row => {
    if (row.trim() === '') return { kind: 'blank', text: '' }
    const heading = parseHeading(row)
    return heading !== null ? { kind: 'section', text: heading } : { kind: 'lyric', text: row }
  })
}

// 新しい曲用：行IDを 1から振る
export function parseLyrics(text: string): LyricLine[] {
  return parseRows(text).map((r, i) => ({ id: `l${i + 1}`, ...r }))
}

export function linesToText(lines: LyricLine[]): string {
  return lines.map((l) => (l.kind === 'section' ? `[${l.text}]` : l.kind === 'blank' ? '' : l.text)).join('\n')
}

const key = (r: Row) => `${r.kind}\u0000${r.text}`

// 古い行と新しい行を突き合わせる（変わらない行は同じIDを引き継ぐ）
export function reconcileLines(oldLines: LyricLine[], text: string): LyricLine[] {
  const next = parseRows(text)
  const n = oldLines.length
  const m = next.length
  // 最長共通部分列（変わらなかった行の並び）
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = key(oldLines[i]) === key(next[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const ids: (string | null)[] = new Array(m).fill(null)
  const matchesOld: [number, number][] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (key(oldLines[i]) === key(next[j])) {
      ids[j] = oldLines[i].id
      matchesOld.push([i, j])
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  // 一致しなかった行のうち、同じ位置・同じ種類のものは「書き換えた行」として、IDを引き継ぐ
  const anchors: [number, number][] = [[-1, -1], ...matchesOld, [n, m]]
  for (let a = 0; a < anchors.length - 1; a++) {
    const [oi, nj] = anchors[a]
    const [oi2, nj2] = anchors[a + 1]
    const gapOld = oi2 - oi - 1
    const gapNew = nj2 - nj - 1
    for (let k = 0; k < Math.min(gapOld, gapNew); k++) {
      const o = oldLines[oi + 1 + k]
      const nx = next[nj + 1 + k]
      if (o.kind === nx.kind) ids[nj + 1 + k] = o.id
    }
  }
  return next.map((r, idx) => ({ id: ids[idx] ?? newLineId(), ...r }))
}

// 行の変更に合わせて、コードの配置を整える。外れた（消えた）コードの数も返す
export function cleanPlacements(
  lines: LyricLine[],
  placements: ChordPlacement[],
): { placements: ChordPlacement[]; dropped: number } {
  const byId = new Map(lines.map((l) => [l.id, l]))
  const out: ChordPlacement[] = []
  let dropped = 0
  for (const p of placements) {
    const line = byId.get(p.lineId)
    if (!line || line.kind !== 'lyric') {
      dropped += 1
      continue
    }
    const len = Array.from(line.text).length
    out.push(p.offset > len ? { ...p, offset: len } : p)
  }
  return { placements: out, dropped }
}

export function placementsOnLines(placements: ChordPlacement[], lineIds: Set<string>): number {
  return placements.filter((p) => lineIds.has(p.lineId)).length
}
