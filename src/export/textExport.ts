// TXT・Markdown の出力（歌詞の上にコードを並べた、弾き語り用の形）
import { formatChord, type ChordDisplayMode } from '../chords/chordNames'
import { shapeChord, soundChord, soundKey, type PlaySettings } from '../chords/transpose'
import type { ChordPlacement, Song } from '../data/types'

export type ExportBasis = 'shape' | 'sound' | 'original' // 押さえる形（カポ基準）／鳴るコード／元のコード
export interface TextOptions {
  basis: ExportBasis
  mode: ChordDisplayMode
}

// 文字の表示幅（全角＝2、半角＝1）。等幅フォントで、コードを歌詞の文字の真上に合わせるために使う
export function cellWidth(ch: string): number {
  const c = ch.codePointAt(0) ?? 0
  if (c >= 0x300 && c <= 0x36f) return 0 // 結合文字
  if (c >= 0xff61 && c <= 0xff9f) return 1 // 半角カタカナ
  if (
    (c >= 0x1100 && c <= 0x115f) ||
    (c >= 0x2e80 && c <= 0xa4cf) ||
    (c >= 0xac00 && c <= 0xd7a3) ||
    (c >= 0xf900 && c <= 0xfaff) ||
    (c >= 0xfe30 && c <= 0xfe6f) ||
    (c >= 0xff00 && c <= 0xff60) ||
    (c >= 0xffe0 && c <= 0xffe6) ||
    (c >= 0x1f300 && c <= 0x1faff) ||
    (c >= 0x20000 && c <= 0x3fffd)
  )
    return 2
  return 1
}

export function textWidth(s: string): number {
  return Array.from(s).reduce((a, c) => a + cellWidth(c), 0)
}

function chordName(song: Song, chord: string, o: TextOptions): string {
  const st: PlaySettings = { key: song.key, transpose: song.transpose ?? 0, capo: song.capo }
  const c = o.basis === 'shape' ? shapeChord(chord, st) : o.basis === 'sound' ? soundChord(chord, st) : chord
  return formatChord(c, o.mode)
}

// 歌詞1行の上に置く、コードの行を作る（重ならないように、必要なら右にずらす）
export function chordLine(text: string, placements: ChordPlacement[], name: (c: string) => string): string {
  const chars = Array.from(text)
  const sorted = placements.slice().sort((a, b) => a.offset - b.offset)
  let out = ''
  let width = 0
  for (const p of sorted) {
    const want = textWidth(chars.slice(0, Math.min(p.offset, chars.length)).join(''))
    const col = Math.max(want, width === 0 ? 0 : width + 1)
    out += ' '.repeat(col - width) + name(p.chord)
    width = col + textWidth(name(p.chord))
  }
  return out
}

interface Block {
  heading: string | null
  rows: string[]
}

function buildBlocks(song: Song, o: TextOptions): Block[] {
  const byLine = new Map<string, ChordPlacement[]>()
  for (const p of song.placements) byLine.set(p.lineId, [...(byLine.get(p.lineId) ?? []), p])
  const blocks: Block[] = [{ heading: null, rows: [] }]
  for (const l of song.lines) {
    const cur = blocks[blocks.length - 1]
    if (l.kind === 'section') blocks.push({ heading: l.text, rows: [] })
    else if (l.kind === 'blank') cur.rows.push('')
    else {
      const ps = byLine.get(l.id) ?? []
      if (ps.length) cur.rows.push(chordLine(l.text, ps, (c) => chordName(song, c, o)))
      cur.rows.push(l.text)
    }
  }
  for (const b of blocks) while (b.rows.length && b.rows[b.rows.length - 1] === '') b.rows.pop()
  return blocks.filter((b) => b.heading !== null || b.rows.length > 0)
}

const BASIS_TEXT: Record<ExportBasis, string> = { shape: '押さえる形（カポ基準）', sound: '鳴るコード', original: '元のコード' }

function metaLines(song: Song, o: TextOptions): string[] {
  const st: PlaySettings = { key: song.key, transpose: song.transpose ?? 0, capo: song.capo }
  const meta: string[] = []
  if (song.key) meta.push(`キー：${song.key}${st.transpose !== 0 ? ` → ${soundKey(st) ?? ''}（${st.transpose > 0 ? '+' : ''}${st.transpose}半音）` : ''}`)
  else if (st.transpose !== 0) meta.push(`移調：${st.transpose > 0 ? '+' : ''}${st.transpose}半音`)
  meta.push(`カポ：${st.capo === 0 ? 'なし' : `${st.capo}フレット`}`)
  meta.push(`コード表記：${BASIS_TEXT[o.basis]}`)
  return meta
}

export function toText(song: Song, o: TextOptions): string {
  const out: string[] = [song.title, ...metaLines(song, o).map((m) => m), '']
  for (const b of buildBlocks(song, o)) {
    if (b.heading !== null) out.push(`[${b.heading}]`)
    out.push(...b.rows, '')
  }
  while (out.length && out[out.length - 1] === '') out.pop()
  return out.join('\n') + '\n'
}

export function toMarkdown(song: Song, o: TextOptions): string {
  const out: string[] = [`# ${song.title}`, '', ...metaLines(song, o).map((m) => `- ${m}`), '']
  for (const b of buildBlocks(song, o)) {
    if (b.heading !== null) out.push(`## ${b.heading}`, '')
    if (b.rows.length) out.push('```', ...b.rows, '```', '')
  }
  while (out.length && out[out.length - 1] === '') out.pop()
  return out.join('\n') + '\n'
}
