// 曲データの置き場（STEP 3では「メモリ上だけ」です。ページを読み込み直すと、新規作成した曲や解析結果は消えます）
// 端末への保存（IndexedDB）は、STEP 9で実装します。
import { useSyncExternalStore } from 'react'
import { sampleSongs } from './sampleSongs'
import { parseLyrics } from '../lyrics/lyricsEdit'
import { cleanPlacements } from '../lyrics/lyricsEdit'
import type { AlignmentData, AnalysisData, LyricLine, Song } from './types'

let drafts: Song[] = []
const overrides = new Map<string, Song>() // サンプル曲に加えた変更
let counter = 0
let version = 0
const listeners = new Set<() => void>()

function emit() {
  version += 1
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// 画面から呼ぶと、曲データが変わったときに画面が自動で更新される
export function useSongStoreVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  )
}

export function listSongs(): Song[] {
  return [...drafts, ...sampleSongs.map((s) => overrides.get(s.id) ?? s)]
}

export function getSong(id: string): Song | undefined {
  return listSongs().find((song) => song.id === id)
}

export function updateSong(id: string, patch: Partial<Song>) {
  const next = { updatedAt: new Date().toISOString(), ...patch }
  const di = drafts.findIndex((d) => d.id === id)
  if (di >= 0) {
    drafts = drafts.map((d, i) => (i === di ? { ...d, ...next } : d))
  } else {
    const base = overrides.get(id) ?? sampleSongs.find((s) => s.id === id)
    if (!base) return
    overrides.set(id, { ...base, ...next })
  }
  emit()
}

// ---------- 元に戻す／やり直す ----------
// 歌詞の行とコードの配置の変更を、曲ごとに記録する（メモリ上だけ。最大100回分）
interface Snapshot {
  lines: LyricLine[]
  placements: Song['placements']
}
interface History {
  past: Snapshot[]
  future: Snapshot[]
  lastKey: string | null
  lastAt: number
}
const histories = new Map<string, History>()
const HISTORY_LIMIT = 100
const COALESCE_MS = 1500

function historyOf(id: string): History {
  let h = histories.get(id)
  if (!h) {
    h = { past: [], future: [], lastKey: null, lastAt: 0 }
    histories.set(id, h)
  }
  return h
}

// 変更の直前の状態を記録する。同じ coalesceKey の変更が続くとき（文字入力など）は、1回分にまとめる
function recordHistory(song: Song, coalesceKey?: string) {
  const h = historyOf(song.id)
  const now = Date.now()
  if (coalesceKey && h.lastKey === coalesceKey && now - h.lastAt < COALESCE_MS) {
    h.lastAt = now
    h.future = []
    return
  }
  h.past.push({ lines: song.lines, placements: song.placements })
  if (h.past.length > HISTORY_LIMIT) h.past.shift()
  h.future = []
  h.lastKey = coalesceKey ?? null
  h.lastAt = now
}

export function canUndo(id: string): boolean {
  return (histories.get(id)?.past.length ?? 0) > 0
}

export function canRedo(id: string): boolean {
  return (histories.get(id)?.future.length ?? 0) > 0
}

function restore(song: Song, snap: Snapshot) {
  const lyricIds = new Set(snap.lines.filter((l) => l.kind === 'lyric').map((l) => l.id))
  const alignment = song.alignment
    ? { ...song.alignment, entries: song.alignment.entries.filter((e) => lyricIds.has(e.lineId)) }
    : null
  updateSong(song.id, { lines: snap.lines, placements: snap.placements, alignment })
}

export function undo(id: string): boolean {
  const song = getSong(id)
  const h = histories.get(id)
  if (!song || !h || h.past.length === 0) return false
  h.future.push({ lines: song.lines, placements: song.placements })
  h.lastKey = null
  restore(song, h.past.pop()!)
  return true
}

export function redo(id: string): boolean {
  const song = getSong(id)
  const h = histories.get(id)
  if (!song || !h || h.future.length === 0) return false
  h.past.push({ lines: song.lines, placements: song.placements })
  h.lastKey = null
  restore(song, h.future.pop()!)
  return true
}

// 歌詞の行を差し替える。コードの配置は、新しい行に合わせて整える（外れたコードの数を返す）
export function setSongLines(id: string, lines: LyricLine[], coalesceKey?: string): number {
  const song = getSong(id)
  if (!song) return 0
  const { placements, dropped } = cleanPlacements(lines, song.placements)
  // 歌詞の行が変わったら、なくなった行の時間情報は外す
  const lyricIds = new Set(lines.filter((l) => l.kind === 'lyric').map((l) => l.id))
  const alignment = song.alignment
    ? { ...song.alignment, entries: song.alignment.entries.filter((e) => lyricIds.has(e.lineId)) }
    : null
  recordHistory(song, coalesceKey)
  updateSong(id, { lines, placements, alignment })
  return dropped
}

export function setPlacements(id: string, placements: Song['placements']) {
  const song = getSong(id)
  if (!song) return
  recordHistory(song)
  updateSong(id, { placements })
}

export function setAlignment(id: string, alignment: AlignmentData | null) {
  updateSong(id, { alignment })
}

// 解析結果を直す（関数で受け取って、新しい解析結果に置き換える）。キーが変わったら、曲のキーにも反映する
export function updateAnalysis(id: string, change: (analysis: AnalysisData) => AnalysisData) {
  const song = getSong(id)
  if (!song?.analysis) return
  const analysis = change(song.analysis)
  updateSong(id, { analysis, key: analysis.key })
}

export { parseLyrics }

export function createDraft(input: {
  title: string
  lyricsText: string
  audioFileName: string | null
}): Song {
  counter += 1
  const song: Song = {
    id: `draft-${Date.now()}-${counter}`,
    title: input.title.trim() || '無題の曲',
    key: null,
    capo: 0,
    updatedAt: new Date().toISOString(),
    saveState: 'unsaved',
    audioFileName: input.audioFileName,
    lines: parseLyrics(input.lyricsText),
    placements: [],
    analysis: null,
    alignment: null,
  }
  drafts = [song, ...drafts]
  emit()
  return song
}

// コードの押さえ方の選択を保存する（コード名 → 押さえ方の目印）。選択を外すときは key を null にする
export function setFingering(id: string, chord: string, key: string | null) {
  const cur = getSong(id)
  if (!cur) return
  const next = { ...(cur.fingerings ?? {}) }
  if (key === null) delete next[chord]
  else next[chord] = key
  updateSong(id, { fingerings: next })
}

// 移調（半音）とカポの設定を保存する。元のコードは書き換えない
export function setPlaySettings(id: string, patch: { transpose?: number; capo?: number }) {
  updateSong(id, patch)
}
