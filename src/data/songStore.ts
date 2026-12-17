// 曲データの置き場（STEP 3では「メモリ上だけ」です。ページを読み込み直すと、新規作成した曲や解析結果は消えます）
// 端末への保存（IndexedDB）は、STEP 9で実装します。
import { useSyncExternalStore } from 'react'
import { sampleSongs } from './sampleSongs'
import type { AnalysisData, LyricLine, Song } from './types'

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

// 解析結果を直す（関数で受け取って、新しい解析結果に置き換える）。キーが変わったら、曲のキーにも反映する
export function updateAnalysis(id: string, change: (analysis: AnalysisData) => AnalysisData) {
  const song = getSong(id)
  if (!song?.analysis) return
  const analysis = change(song.analysis)
  updateSong(id, { analysis, key: analysis.key })
}

// 歌詞のテキストを行ごとに分ける。[Verse 1] のような見出し行は、見出しとして扱う（簡易版。本格的な認識はSTEP 4）
export function parseLyrics(text: string): LyricLine[] {
  const rows = text.replace(/\r\n?/g, '\n').split('\n').map((row) => row.replace(/\s+$/, ''))
  while (rows.length > 0 && rows[0] === '') rows.shift()
  while (rows.length > 0 && rows[rows.length - 1] === '') rows.pop()
  const lines: LyricLine[] = []
  rows.forEach((row, index) => {
    const id = `l${index + 1}`
    const heading = /^\s*[[［【](.+?)[\]］】]\s*$/.exec(row)
    if (heading) lines.push({ id, kind: 'section', text: heading[1].trim() })
    else if (row === '') lines.push({ id, kind: 'blank', text: '' })
    else lines.push({ id, kind: 'lyric', text: row })
  })
  return lines
}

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
  }
  drafts = [song, ...drafts]
  emit()
  return song
}
