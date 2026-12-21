// コード進行から、曲のキー（調）を推定する
// 考え方：各キーの「よく使われるコード」と、実際のコードを見比べて、時間の長さ×AIの確からしさで点数をつける。
// G と Em のように見分けがつきにくい組み合わせがあるので、点数の高い順に3つ候補を出して、選べるようにする。

import { parseChord } from './chordNames'

interface SegmentLike {
  start: number
  end: number
  label: string
  confidence: number | null
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_TO_SHARP: Record<string, string> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' }

function rootIndex(root: string): number {
  return NOTE_NAMES.indexOf(FLAT_TO_SHARP[root] ?? root)
}

type Triad = 'M' | 'm' | 'dim' | 'aug' | 'sus'

function triadOf(quality: string): Triad {
  if (quality === '' || quality === '7' || quality === 'maj7' || quality === '6') return 'M'
  if (quality === 'm' || quality === 'm7' || quality === 'm6' || quality === 'mM7') return 'm'
  if (quality === 'dim' || quality === 'dim7' || quality === 'm7(b5)') return 'dim'
  if (quality === 'aug') return 'aug'
  return 'sus'
}

// 各キーの中で「自然に出てくる」コード（主音からの半音の数 → 種類）
const MAJOR_KEY: Record<number, Triad> = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm', 11: 'dim' }
const MINOR_KEY: Record<number, Triad> = { 0: 'm', 2: 'dim', 3: 'M', 5: 'm', 7: 'm', 8: 'M', 10: 'M' }

function scoreKey(segments: SegmentLike[], tonic: number, minor: boolean): number {
  const table = minor ? MINOR_KEY : MAJOR_KEY
  let score = 0
  for (const seg of segments) {
    const p = parseChord(seg.label)
    if (!p) continue
    const weight = Math.max(0, seg.end - seg.start) * (seg.confidence ?? 1)
    const degree = (rootIndex(p.root) - tonic + 12) % 12
    const triad = triadOf(p.quality)
    const natural = table[degree]
    let point: number
    if (natural === triad) point = 1
    else if (minor && degree === 7 && triad === 'M') point = 1 // マイナーキーの V（B7→Em など）
    else if (natural !== undefined) point = 0.2 // キー内の音だが、種類が違う
    else point = -0.5 // キーの外
    if (point > 0 && degree === 0) point += 0.15 // 主和音
    else if (point > 0 && degree === 7) point += 0.08 // 属和音
    score += weight * point
  }
  return score
}

export function keyName(tonic: number, minor: boolean): string {
  return NOTE_NAMES[tonic] + (minor ? 'm' : '')
}

export const ALL_KEY_NAMES: string[] = [
  ...NOTE_NAMES.map((n) => n),
  ...NOTE_NAMES.map((n) => `${n}m`),
]

export interface KeyCandidateResult {
  name: string
  score: number
}

// 点数の高い順に、上位3つを返す（点数は、いちばん長く鳴っている時間の秒数のようなもの）
export function estimateKeyFromChords(segments: SegmentLike[]): KeyCandidateResult[] {
  const all: KeyCandidateResult[] = []
  for (let t = 0; t < 12; t++) {
    all.push({ name: keyName(t, false), score: scoreKey(segments, t, false) })
    all.push({ name: keyName(t, true), score: scoreKey(segments, t, true) })
  }
  all.sort((a, b) => b.score - a.score)
  return all.slice(0, 3)
}

// そのキーでよく使うコード（選ぶときの候補）。例：G → G, Am, Bm, C, D, Em
export function diatonicChords(key: string | null): string[] {
  if (!key) return []
  const minor = key.endsWith('m')
  const tonic = NOTE_NAMES.indexOf(FLAT_TO_SHARP[key.replace(/m$/, '')] ?? key.replace(/m$/, ''))
  if (tonic < 0) return []
  const name = (semi: number, suffix: string) => NOTE_NAMES[(tonic + semi) % 12] + suffix
  return minor
    ? [name(0, 'm'), name(3, ''), name(5, 'm'), name(7, ''), name(8, ''), name(10, '')]
    : [name(0, ''), name(2, 'm'), name(4, 'm'), name(5, ''), name(7, ''), name(9, 'm')]
}
