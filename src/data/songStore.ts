// 曲データの置き場。変更は、少し待ってから自動で、この端末（IndexedDB）に保存します。
import { useSyncExternalStore } from 'react'
import { sampleSongs } from './sampleSongs'
import { parseLyrics } from '../lyrics/lyricsEdit'
import { cleanPlacements } from '../lyrics/lyricsEdit'
import { deleteStoredSong, loadAllSongs, requestPersistentStorage, saveSong } from './persist'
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
  const isDraft = drafts.some((d) => d.id === id)
  // サンプル曲は保存しない。ふつうの曲は、変更したら「保存中」にして、自動保存の予約をする
  const next = { updatedAt: new Date().toISOString(), ...(isDraft ? { saveState: 'unsaved' as const } : {}), ...patch }
  const di = drafts.findIndex((d) => d.id === id)
  if (di >= 0) {
    drafts = drafts.map((d, i) => (i === di ? { ...d, ...next } : d))
  } else {
    const base = overrides.get(id) ?? sampleSongs.find((s) => s.id === id)
    if (!base) return
    overrides.set(id, { ...base, ...next })
  }
  emit()
  if (isDraft) scheduleSave(id)
}

// ---------- 自動保存 ----------
const SAVE_DELAY_MS = 600
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()
export let lastSaveError: string | null = null

function setSaveState(id: string, state: Song['saveState']) {
  const di = drafts.findIndex((d) => d.id === id)
  if (di < 0 || drafts[di].saveState === state) return
  drafts = drafts.map((d, i) => (i === di ? { ...d, saveState: state } : d))
  emit()
}

function scheduleSave(id: string) {
  const t = saveTimers.get(id)
  if (t) clearTimeout(t)
  saveTimers.set(id, setTimeout(() => void saveNow(id), SAVE_DELAY_MS))
}

async function saveNow(id: string) {
  const t = saveTimers.get(id)
  if (t) clearTimeout(t)
  saveTimers.delete(id)
  const song = drafts.find((d) => d.id === id)
  if (!song) return
  setSaveState(id, 'saving')
  try {
    await saveSong(song)
    lastSaveError = null
    // 保存している間にまた変更があったら、そのまま「保存中」にしておく（次の保存の予約が入っている）
    if (!saveTimers.has(id)) setSaveState(id, 'saved')
  } catch (e) {
    lastSaveError = e instanceof Error ? e.message : String(e)
    setSaveState(id, 'error')
  }
}

// 画面を閉じる・アプリを切り替えるときに、予約中の保存をすぐ実行する
export function flushSaves() {
  for (const id of [...saveTimers.keys()]) void saveNow(id)
}

// ---------- 起動時の読み込み ----------
let ready = false
let loadError: string | null = null
let skippedRecords = 0

export function isStoreReady(): boolean {
  return ready
}
export function getLoadInfo(): { error: string | null; skipped: number } {
  return { error: loadError, skipped: skippedRecords }
}

export async function initStore(): Promise<void> {
  try {
    const { songs, skipped } = await loadAllSongs()
    skippedRecords = skipped
    // 読み込み中に作った曲があれば、そちらを残す
    const have = new Set(drafts.map((d) => d.id))
    drafts = [...drafts, ...songs.filter((s) => !have.has(s.id))].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    void requestPersistentStorage()
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e)
  }
  ready = true
  emit()
}

// 同じIDの曲が、すでにあるか（サンプル曲のIDも、衝突として扱う）
export function hasSongId(id: string): boolean {
  return drafts.some((d) => d.id === id) || sampleSongs.some((s) => s.id === id)
}

export type ImportConflict = 'overwrite' | 'copy' | 'skip'

// 読み込んだ曲を、保存する。同じIDの曲があるときは、conflict に従う（上書き／別の曲として追加／読み込まない）
export function importSongs(songs: Song[], conflict: ImportConflict): { added: number; overwritten: number; copied: number; skipped: number } {
  const r = { added: 0, overwritten: 0, copied: 0, skipped: 0 }
  for (const s of songs) {
    const now = new Date().toISOString()
    const exists = hasSongId(s.id)
    const isDraft = drafts.some((d) => d.id === s.id)
    if (!exists) {
      drafts = [{ ...s, saveState: 'unsaved', updatedAt: now }, ...drafts]
      scheduleSave(s.id)
      r.added += 1
    } else if (conflict === 'overwrite' && isDraft) {
      drafts = drafts.map((d) => (d.id === s.id ? { ...s, saveState: 'unsaved' as const, updatedAt: now } : d))
      histories.delete(s.id)
      scheduleSave(s.id)
      r.overwritten += 1
    } else if (conflict === 'skip') {
      r.skipped += 1
    } else {
      // 別の曲として追加する（サンプル曲のIDと同じときも、ここ）
      counter += 1
      const id = `draft-${Date.now()}-${counter}`
      drafts = [{ ...s, id, title: `${s.title}（コピー）`, saveState: 'unsaved', updatedAt: now }, ...drafts]
      scheduleSave(id)
      r.copied += 1
    }
  }
  emit()
  return r
}

// 曲を削除する（この端末の保存データも消えます）
export async function deleteSong(id: string): Promise<void> {
  const t = saveTimers.get(id)
  if (t) clearTimeout(t)
  saveTimers.delete(id)
  drafts = drafts.filter((d) => d.id !== id)
  histories.delete(id)
  emit()
  try {
    await deleteStoredSong(id)
  } catch (e) {
    lastSaveError = e instanceof Error ? e.message : String(e)
  }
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
  scheduleSave(song.id)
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
