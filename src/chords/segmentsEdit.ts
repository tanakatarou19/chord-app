// コードの区間（セグメント）の整理と、手での修正

import type { ChordSegmentData } from '../data/types'
import { NO_CHORD_LABEL } from './chordNames'

let idCounter = 0
export function newSegmentId(): string {
  idCounter += 1
  return `seg-${Date.now().toString(36)}-${idCounter}`
}

// 同じコードが続いていたら、1つにまとめる
export function mergeAdjacent(segments: ChordSegmentData[]): ChordSegmentData[] {
  const out: ChordSegmentData[] = []
  for (const seg of segments) {
    const prev = out[out.length - 1]
    if (prev && prev.label === seg.label) {
      const d1 = prev.end - prev.start
      const d2 = seg.end - seg.start
      const conf =
        prev.confidence === null || seg.confidence === null
          ? null
          : (prev.confidence * d1 + seg.confidence * d2) / Math.max(d1 + d2, 1e-9)
      out[out.length - 1] = { ...prev, end: seg.end, confidence: conf, edited: prev.edited || seg.edited }
    } else {
      out.push({ ...seg })
    }
  }
  return out
}

// 短すぎる区間（ノイズ）を、となりの区間に吸収してから、同じコードをまとめる
export function cleanSegments(segments: ChordSegmentData[], minSec = 0.3): ChordSegmentData[] {
  let list = mergeAdjacent(segments)
  for (;;) {
    let shortest = -1
    let shortestDur = Infinity
    list.forEach((seg, i) => {
      const dur = seg.end - seg.start
      if (dur < minSec && dur < shortestDur) {
        shortest = i
        shortestDur = dur
      }
    })
    if (shortest < 0 || list.length <= 1) break
    const seg = list[shortest]
    const prev = list[shortest - 1]
    const next = list[shortest + 1]
    // 長いほうのとなりに吸収する
    const toPrev = prev && (!next || prev.end - prev.start >= next.end - next.start)
    const copy = list.slice()
    if (toPrev) copy[shortest - 1] = { ...prev, end: seg.end }
    else copy[shortest + 1] = { ...next, start: seg.start }
    copy.splice(shortest, 1)
    list = mergeAdjacent(copy)
  }
  return list
}

// 1つの区間のコードを手で直す
export function changeSegmentChord(segments: ChordSegmentData[], id: string, label: string): ChordSegmentData[] {
  return mergeAdjacent(
    segments.map((s) => (s.id === id ? { ...s, label, confidence: null, edited: true } : s)),
  )
}

// 区間を削除する（前の区間が、その時間をひきつぐ。先頭なら次の区間がひきつぐ）
export function deleteSegment(segments: ChordSegmentData[], id: string): ChordSegmentData[] {
  const i = segments.findIndex((s) => s.id === id)
  if (i < 0 || segments.length <= 1) return segments
  const seg = segments[i]
  const copy = segments.slice()
  if (i > 0) copy[i - 1] = { ...copy[i - 1], end: seg.end }
  else copy[1] = { ...copy[1], start: seg.start }
  copy.splice(i, 1)
  return mergeAdjacent(copy)
}

// 「C → D → Em → G」のような進行の文字列（N.C.は除く。同じコードの連続は1つにする）
export function progressionLabels(segments: ChordSegmentData[], format: (label: string) => string): string[] {
  const out: string[] = []
  for (const s of segments) {
    if (s.label === NO_CHORD_LABEL || s.label === '?') continue
    const text = format(s.label)
    if (out[out.length - 1] !== text) out.push(text)
  }
  return out
}

export function progressionText(segments: ChordSegmentData[], format: (label: string) => string): string {
  return progressionLabels(segments, format).join(' → ')
}

export const LOW_CONFIDENCE = 0.6

// AIの確からしさが低い（要確認）区間か
export function isLowConfidence(seg: ChordSegmentData): boolean {
  return seg.confidence !== null && seg.confidence < LOW_CONFIDENCE && seg.label !== NO_CHORD_LABEL
}
