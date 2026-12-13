// 曲データの置き場（STEP 1では「メモリ上だけ」です。ページを読み込み直すと、新規作成した曲は消えます）
// 端末への保存（IndexedDB）は、STEP 9で実装します。
import { sampleSongs } from './sampleSongs'
import type { LyricLine, Song } from './types'

const drafts: Song[] = []
let counter = 0

export function listSongs(): Song[] {
  return [...drafts, ...sampleSongs]
}

export function getSong(id: string): Song | undefined {
  return listSongs().find((song) => song.id === id)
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
  }
  drafts.unshift(song)
  return song
}
