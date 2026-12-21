// JSONの書き出し・読み込み（バックアップと復元）
//
// - JSONには、曲のデータ（歌詞・コード・配置・時間情報・設定）だけを入れます。音声ファイル本体は入れません。
// - 読み込むときは、形式・バージョン・中身を検査し、決まった項目だけを取り出します（余計なデータは捨てます）。
// - 不正なデータは、読み込みません（いまの曲データは壊れません）。

import { cleanPlacements } from '../lyrics/lyricsEdit'
import type { AlignmentData, AnalysisData, ChordPlacement, LyricLine, Song } from '../data/types'

export const FORMAT_ID = 'chord-app-song'
export const SCHEMA_VERSION = 1
const MAX_BYTES = 30 * 1024 * 1024
const MAX_SONGS = 500

export class ImportError extends Error {}

export interface ExportFile {
  app: typeof FORMAT_ID
  schemaVersion: number
  exportedAt: string
  songs: SongJson[]
}
export type SongJson = Omit<Song, 'saveState'>

// ---- 書き出し ----
export function toSongJson(song: Song): SongJson {
  const { saveState: _s, ...rest } = song
  void _s
  return JSON.parse(JSON.stringify(rest))
}

export function buildExport(songs: Song[]): ExportFile {
  return { app: FORMAT_ID, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), songs: songs.map(toSongJson) }
}

export function exportText(songs: Song[]): string {
  return JSON.stringify(buildExport(songs), null, 2)
}

// ファイル名に使える形にする（文字・数字・空白・. _ - だけ）
export function safeFileName(title: string, fallback = '曲'): string {
  const s = Array.from(title.normalize('NFC'))
    .filter((c) => /[\p{L}\p{N} ._-]/u.test(c))
    .join('')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 60)
  return s || fallback
}

// ---- 読み込み ----
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isStr = (x: unknown): x is string => typeof x === 'string'
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

function fail(where: string, what: string): never {
  throw new ImportError(`${where}：${what}`)
}

function readLines(raw: unknown, where: string): LyricLine[] {
  if (!Array.isArray(raw)) fail(where, '歌詞のデータがありません')
  const seen = new Set<string>()
  return raw.map((l, i) => {
    if (!isObj(l) || !isStr(l.id) || !isStr(l.text) || (l.kind !== 'lyric' && l.kind !== 'section' && l.kind !== 'blank'))
      fail(where, `歌詞の${i + 1}行目の形が正しくありません`)
    if (seen.has(l.id)) fail(where, `歌詞の行IDが重複しています（${l.id}）`)
    seen.add(l.id)
    return { id: l.id, kind: l.kind, text: l.text }
  })
}

function readPlacements(raw: unknown, where: string): ChordPlacement[] {
  if (!Array.isArray(raw)) fail(where, 'コード配置のデータがありません')
  return raw.map((p, i) => {
    if (!isObj(p) || !isStr(p.id) || !isStr(p.lineId) || !isStr(p.chord) || !isNum(p.offset) || p.offset < 0 || !Number.isInteger(p.offset))
      fail(where, `コード配置の${i + 1}件目の形が正しくありません`)
    const out: ChordPlacement = { id: p.id, lineId: p.lineId, offset: p.offset, chord: p.chord }
    if (isNum(p.time)) out.time = p.time
    if (p.source === 'auto' || p.source === 'manual') out.source = p.source
    if (p.uncertain === true) out.uncertain = true
    return out
  })
}

function readAnalysis(raw: unknown, where: string): AnalysisData | null {
  if (raw === null || raw === undefined) return null
  if (!isObj(raw) || !Array.isArray(raw.segments)) fail(where, '解析結果の形が正しくありません')
  const segments = raw.segments.map((s, i) => {
    if (!isObj(s) || !isStr(s.id) || !isNum(s.start) || !isNum(s.end) || !isStr(s.label)) fail(where, `解析結果の${i + 1}区間目の形が正しくありません`)
    return { id: s.id, start: s.start, end: s.end, label: s.label, confidence: isNum(s.confidence) ? s.confidence : null, edited: s.edited === true }
  })
  const keyCandidates = Array.isArray(raw.keyCandidates)
    ? raw.keyCandidates.filter((k): k is { name: string; score: number } => isObj(k) && isStr(k.name) && isNum(k.score)).map((k) => ({ name: k.name, score: k.score }))
    : []
  const t = isObj(raw.timing) ? raw.timing : {}
  const n = (x: unknown) => (isNum(x) ? x : 0)
  return {
    analyzedAt: isStr(raw.analyzedAt) ? raw.analyzedAt : new Date().toISOString(),
    durationSec: n(raw.durationSec),
    segments,
    keyCandidates,
    key: isStr(raw.key) ? raw.key : null,
    timing: { decodeSec: n(t.decodeSec), loadSec: n(t.loadSec), cqtSec: n(t.cqtSec), modelSec: n(t.modelSec), heapMb: isNum(t.heapMb) ? t.heapMb : null },
  }
}

function readAlignment(raw: unknown, where: string): AlignmentData | null {
  if (raw === null || raw === undefined) return null
  if (!isObj(raw) || !Array.isArray(raw.entries)) fail(where, '歌詞の時間情報の形が正しくありません')
  const entries = raw.entries.map((e, i) => {
    if (!isObj(e) || !isStr(e.lineId) || !isNum(e.start)) fail(where, `歌詞の時間情報の${i + 1}件目の形が正しくありません`)
    return { lineId: e.lineId, start: e.start, source: e.source === 'manual' ? ('manual' as const) : ('auto' as const), uncertain: e.uncertain === true }
  })
  return { method: 'estimate-v1', updatedAt: isStr(raw.updatedAt) ? raw.updatedAt : new Date().toISOString(), durationSec: isNum(raw.durationSec) ? raw.durationSec : 0, entries }
}

function readSong(raw: unknown, index: number): { song: Song; warnings: string[] } {
  const where = `${index + 1}曲目`
  if (!isObj(raw)) fail(where, '曲データの形が正しくありません')
  if (!isStr(raw.id) || !raw.id) fail(where, '曲のIDがありません')
  if (!isStr(raw.title)) fail(where, '曲名がありません')
  const warnings: string[] = []
  const lines = readLines(raw.lines, where)
  const placementsRaw = readPlacements(raw.placements, where)
  const { placements, dropped } = cleanPlacements(lines, placementsRaw)
  if (dropped > 0) warnings.push(`「${raw.title}」：歌詞にない行に置かれたコード ${dropped} 個は、読み込みませんでした`)
  const alignment = readAlignment(raw.alignment, where)
  const lyricIds = new Set(lines.filter((l) => l.kind === 'lyric').map((l) => l.id))
  const capo = isNum(raw.capo) && Number.isInteger(raw.capo) ? Math.max(0, Math.min(12, raw.capo)) : 0
  const transpose = isNum(raw.transpose) && Number.isInteger(raw.transpose) ? Math.max(-11, Math.min(11, raw.transpose)) : 0
  const fingerings: Record<string, string> = {}
  if (isObj(raw.fingerings)) for (const [k, v] of Object.entries(raw.fingerings)) if (isStr(v) && /^[x0-9,]{11,17}$/.test(v)) fingerings[k] = v
  const song: Song = {
    id: raw.id,
    title: raw.title,
    key: isStr(raw.key) ? raw.key : null,
    capo,
    transpose,
    updatedAt: isStr(raw.updatedAt) ? raw.updatedAt : new Date().toISOString(),
    saveState: 'unsaved',
    audioFileName: isStr(raw.audioFileName) ? raw.audioFileName : null,
    lines,
    placements,
    analysis: readAnalysis(raw.analysis, where),
    alignment: alignment ? { ...alignment, entries: alignment.entries.filter((e) => lyricIds.has(e.lineId)) } : null,
    fingerings,
  }
  return { song, warnings }
}

export interface ParsedImport {
  songs: Song[]
  warnings: string[]
}

export function parseImport(text: string): ParsedImport {
  if (text.length > MAX_BYTES) throw new ImportError('ファイルが大きすぎます（30MBまで）。このアプリで書き出したJSONか確認してください')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ImportError('JSONとして読めませんでした。このアプリで書き出したファイルか、途中で切れていないか確認してください')
  }
  if (!isObj(data) || data.app !== FORMAT_ID) throw new ImportError('このアプリで書き出したJSONではありません')
  if (!isNum(data.schemaVersion) || !Number.isInteger(data.schemaVersion) || data.schemaVersion < 1)
    throw new ImportError('データ形式のバージョンが読み取れません')
  if (data.schemaVersion > SCHEMA_VERSION)
    throw new ImportError(`このファイルは、新しい版のアプリ（データ形式 ${data.schemaVersion}）で書き出されています。このアプリ（形式 ${SCHEMA_VERSION}）では読み込めません。アプリを更新してください`)
  if (!Array.isArray(data.songs) || data.songs.length === 0) throw new ImportError('曲のデータが入っていません')
  if (data.songs.length > MAX_SONGS) throw new ImportError('曲の数が多すぎます')
  // ここに、古いバージョンから新しいバージョンへの変換を足していく（いまは形式1だけ）
  const songs: Song[] = []
  const warnings: string[] = []
  const ids = new Set<string>()
  data.songs.forEach((raw, i) => {
    const r = readSong(raw, i)
    if (ids.has(r.song.id)) throw new ImportError(`${i + 1}曲目：同じIDの曲がファイルの中に複数あります`)
    ids.add(r.song.id)
    songs.push(r.song)
    warnings.push(...r.warnings)
  })
  return { songs, warnings }
}
