// キー変更・移調・カポ
//
// 曲に保存してあるコード（元のコード）は、いっさい書き換えません。
// 設定（移調の半音数・カポ）から、そのつど「表示するコード名」を計算します。
//   鳴るコード（実音）  ＝ 元のコード を 移調 だけずらしたもの
//   押さえる形（カポ）  ＝ 鳴るコード を カポのフレット数だけ下げたもの（カポをつけると、同じ音が低い形で弾ける）

import { parseChord } from './chordNames'

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const PC: Record<string, number> = {}
SHARP.forEach((n, i) => (PC[n] = i))
FLAT.forEach((n, i) => (PC[n] = i))

export const MAX_CAPO = 9

const mod12 = (n: number) => ((n % 12) + 12) % 12

// キー（'G'、'Em'、'F#m' など）を分解する。読めなければ null
export function parseKey(key: string | null): { tonic: number; minor: boolean } | null {
  if (!key) return null
  const m = /^([A-G][#b]?)(m?)$/.exec(key.trim())
  if (!m || !(m[1] in PC)) return null
  return { tonic: PC[m[1]], minor: m[2] === 'm' }
}

// フラットで書く方が自然なキーか（F、B♭、E♭、A♭、D♭ ／ Dm、Gm、Cm、Fm、B♭m、E♭m）
export function keyPrefersFlats(key: string | null): boolean {
  const k = parseKey(key)
  if (!k) return false
  return (k.minor ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1]).includes(k.tonic)
}

export function shiftKey(key: string | null, semitones: number): string | null {
  const k = parseKey(key)
  if (!k) return key
  const flats = keyPrefersFlats(SHARP[mod12(k.tonic + semitones)] + (k.minor ? 'm' : ''))
  return (flats ? FLAT : SHARP)[mod12(k.tonic + semitones)] + (k.minor ? 'm' : '')
}

// コード名を半音ずらす。コードでないもの（N.C. や ?）はそのまま。「C/E」のような分数コードの低音もずらす
export function transposeChord(label: string, semitones: number, flats: boolean): string {
  const p = parseChord(label)
  if (!p || !(p.root in PC)) return label
  const names = flats ? FLAT : SHARP
  const root = names[mod12(PC[p.root] + semitones)]
  const slash = /^(.*)\/([A-G][#b]?)$/.exec(p.quality)
  if (slash && slash[2] in PC) return root + slash[1] + '/' + names[mod12(PC[slash[2]] + semitones)]
  return root + p.quality
}

export interface PlaySettings {
  key: string | null // 元のキー
  transpose: number // 半音（−11〜+11）
  capo: number // 0〜MAX_CAPO
}

export type ChordBasis = 'shape' | 'sound' // 歌詞の上に出すコード：押さえる形／鳴るコード

export function soundKey(s: PlaySettings): string | null {
  return shiftKey(s.key, s.transpose)
}

// 鳴るコード（移調後。カポは関係なし）
export function soundChord(label: string, s: PlaySettings): string {
  return transposeChord(label, s.transpose, keyPrefersFlats(soundKey(s)))
}

// 押さえる形（移調後の音を、カポの分だけ低い形にしたもの）
export function shapeChord(label: string, s: PlaySettings): string {
  const k = shiftKey(s.key, s.transpose - s.capo)
  return transposeChord(label, s.transpose - s.capo, keyPrefersFlats(k))
}

export function isDefaultSettings(s: PlaySettings): boolean {
  return s.transpose === 0 && s.capo === 0
}

// 「Gに移調したい」→ 何半音動かすか（−5〜+6 のうち近い方）
export function semitonesBetweenKeys(from: string | null, to: string): number | null {
  const a = parseKey(from)
  const b = parseKey(to)
  if (!a || !b) return null
  const d = mod12(b.tonic - a.tonic)
  return d > 6 ? d - 12 : d
}

export function normalizeTranspose(n: number): number {
  const d = mod12(n)
  return d > 6 ? d - 12 : d
}

// カポを何フレットにすると、オープンコードで弾きやすいか（使うコードのうち、オープンの形がある数）
export function capoSuggestions(
  chords: { chord: string; weight: number }[],
  s: Pick<PlaySettings, 'key' | 'transpose'>,
  hasOpenForm: (shapeChord: string) => boolean,
): { capo: number; open: number; total: number }[] {
  const total = chords.reduce((a, c) => a + c.weight, 0)
  const out: { capo: number; open: number; total: number }[] = []
  for (let capo = 0; capo <= MAX_CAPO; capo++) {
    let open = 0
    for (const c of chords) if (hasOpenForm(shapeChord(c.chord, { ...s, capo }))) open += c.weight
    out.push({ capo, open, total })
  }
  return out.sort((a, b) => b.open - a.open || a.capo - b.capo)
}
