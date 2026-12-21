// ギターのコードの押さえ方（コードダイアグラム）
//
// 6本の弦は、低い方から「6弦(E) 5弦(A) 4弦(D) 3弦(G) 2弦(B) 1弦(E)」の順。
// 押さえ方は frets の6個の数字で表す：  -1＝弾かない（×）／0＝開放弦（押さえない）／1以上＝そのフレットを押さえる
//
// 候補は3種類：
//  1. オープンコード（C、G、Am など、低いフレットで弾く基本の形）…あらかじめ用意した表
//  2. 6弦ルートのバレー（Eの形を、ずらして使う）
//  3. 5弦ルートのバレー（Aの形を、ずらして使う）
// 表にない種類のコード（9th など）は、押さえ方を出さずに、近い形で代用したことを明示する。

import { parseChord } from './chordNames'

export interface Voicing {
  key: string // 保存用の目印。frets をコンマでつないだもの（例 'x,3,2,0,1,0'）
  frets: number[] // 6弦→1弦。-1＝弾かない
  fingers: number[] // 各弦を押さえる指（0＝なし）。おおよその目安
  baseFret: number // 図の一番上のフレット番号（1＝ナットから）
  barre: { fret: number; from: number; to: number } | null // セーハ（人差し指で複数の弦を押さえる）。弦番号は 0〜5（6弦→1弦）
  kind: 'open' | 'barre-6' | 'barre-5'
  label: string // 「オープン」「6弦ルート（バレー）」など
}

const PC: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 }
const OPEN_STRINGS = [4, 9, 2, 7, 11, 4] // 6弦→1弦の開放弦の音（E A D G B E）

export function rootPitchClass(root: string): number | null {
  return root in PC ? PC[root] : null
}

// 質（m7 など）ごとの構成音（ルートからの半音数）
const TONES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  mM7: [0, 3, 7, 11],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  aug: [0, 4, 8],
  'm7(b5)': [0, 3, 6, 10],
}

export function chordTones(root: string, quality: string): number[] | null {
  const r = rootPitchClass(root)
  const t = TONES[quality]
  if (r === null || !t) return null
  return t.map((x) => (r + x) % 12)
}

export function isSupportedChord(label: string): boolean {
  const p = parseChord(label)
  return !!p && chordTones(p.root, p.quality) !== null
}

// 押さえた結果、実際に鳴る音（半音の番号 0〜11）を、弦ごとに返す。弾かない弦は null
export function soundedNotes(frets: number[]): (number | null)[] {
  return frets.map((f, i) => (f < 0 ? null : (OPEN_STRINGS[i] + f) % 12))
}

// ---- 1. オープンコードの表 ----
// 書き方：6弦→1弦。x＝弾かない。（指番号は押さえる弦だけ、おおよそ）
const OPEN: Record<string, { frets: string; fingers?: string }> = {
  C: { frets: 'x32010', fingers: '032010' },
  D: { frets: 'xx0232', fingers: '000132' },
  E: { frets: '022100', fingers: '023100' },
  G: { frets: '320003', fingers: '210003' },
  A: { frets: 'x02220', fingers: '001230' },
  Am: { frets: 'x02210', fingers: '002310' },
  Dm: { frets: 'xx0231', fingers: '000231' },
  Em: { frets: '022000', fingers: '023000' },
  C7: { frets: 'x32310', fingers: '032410' },
  D7: { frets: 'xx0212', fingers: '000213' },
  E7: { frets: '020100', fingers: '020100' },
  G7: { frets: '320001', fingers: '320001' },
  A7: { frets: 'x02020', fingers: '001020' },
  B7: { frets: 'x21202', fingers: '021304' },
  Cmaj7: { frets: 'x32000', fingers: '032000' },
  Dmaj7: { frets: 'xx0222', fingers: '000111' },
  Emaj7: { frets: '021100', fingers: '032100' },
  Fmaj7: { frets: 'xx3210', fingers: '003210' },
  Gmaj7: { frets: '320002', fingers: '320004' },
  Amaj7: { frets: 'x02120', fingers: '002130' },
  Am7: { frets: 'x02010', fingers: '002010' },
  Dm7: { frets: 'xx0211', fingers: '000211' },
  Em7: { frets: '022030', fingers: '023040' },
  Asus2: { frets: 'x02200', fingers: '001200' },
  Asus4: { frets: 'x02230', fingers: '001340' },
  Dsus2: { frets: 'xx0230', fingers: '000120' },
  Dsus4: { frets: 'xx0233', fingers: '000123' },
  Esus4: { frets: '022200', fingers: '023400' },
  Cadd9: { frets: 'x32030', fingers: '021030' },
  G6: { frets: '320000', fingers: '320000' },
  C6: { frets: 'x32210', fingers: '043210' },
  A6: { frets: 'x02222', fingers: '001234' },
  E6: { frets: '022120', fingers: '023140' },
  Em6: { frets: '022020', fingers: '023040' },
  Am6: { frets: 'x02212', fingers: '002314' },
  Bdim: { frets: 'x2343x', fingers: '012430' },
  Ddim: { frets: 'xx0131', fingers: '000132' },
  Adim7: { frets: 'x01212', fingers: '001324' },
  'A#dim7': { frets: 'x12020', fingers: '012030' },
  Caug: { frets: 'x32110', fingers: '043120' },
  Eaug: { frets: '032110', fingers: '043120' },
  Bm7b5: { frets: 'x2323x', fingers: '012340' },
  'Bm7(b5)': { frets: 'x2323x', fingers: '013240' },
}

function parseFrets(s: string): number[] {
  return Array.from(s).map((c) => (c === 'x' ? -1 : Number(c)))
}

function mk(frets: number[], fingers: number[], kind: Voicing['kind'], label: string, barre: Voicing['barre']): Voicing {
  const pressed = frets.filter((f) => f > 0)
  const min = pressed.length ? Math.min(...pressed) : 1
  const max = pressed.length ? Math.max(...pressed) : 1
  const baseFret = max <= 5 ? 1 : min
  return {
    key: frets.map((f) => (f < 0 ? 'x' : String(f))).join(','),
    frets,
    fingers,
    baseFret,
    barre,
    kind,
    label,
  }
}

// ---- 2・3. ずらして使う形（バレーコード） ----
// 数字は「バレーするフレット」からの差。null＝弾かない
type Shape = (number | null)[]
const SHAPE_6: Record<string, Shape> = {
  '': [0, 2, 2, 1, 0, 0],
  m: [0, 2, 2, 0, 0, 0],
  '7': [0, 2, 0, 1, 0, 0],
  m7: [0, 2, 0, 0, 0, 0],
  maj7: [0, 2, 1, 1, 0, 0],
  sus4: [0, 2, 2, 2, 0, 0],
  '6': [0, 2, 2, 1, 2, 0],
  m6: [0, 2, 2, 0, 2, 0],
}
const SHAPE_5: Record<string, Shape> = {
  '': [null, 0, 2, 2, 2, 0],
  m: [null, 0, 2, 2, 1, 0],
  '7': [null, 0, 2, 0, 2, 0],
  m7: [null, 0, 2, 0, 1, 0],
  maj7: [null, 0, 2, 1, 2, 0],
  sus4: [null, 0, 2, 2, 3, 0],
  sus2: [null, 0, 2, 2, 0, 0],
  '6': [null, 0, 2, 2, 2, 2],
  m6: [null, 0, 2, 2, 1, 2],
  dim: [null, 0, 1, 2, 1, null],
  'm7(b5)': [null, 0, 1, 0, 1, null],
  aug: [null, 0, 3, 2, 2, 1],
  dim7: [null, 0, 1, -1, 1, null],
}

function fromShape(shape: Shape, fret: number): number[] | null {
  const out = shape.map((d) => (d === null ? -1 : fret + d))
  // 「差」がマイナスの音（人差し指より低いフレット）は、実際に押さえられる1フレット以上のときだけ使う
  if (out.some((f, i) => shape[i] !== null && (shape[i] as number) < 0 && f < 1)) return null
  return out
}

function barreInfo(frets: number[], fret: number): Voicing['barre'] {
  // バレーするフレットを、ルートの弦以外にも使っているときだけ、セーハ（人差し指で押さえる）として描く
  const strings = frets.map((f, i) => (f === fret ? i : -1)).filter((i) => i >= 0)
  if (fret < 1 || strings.length < 2) return null
  const from = Math.min(...strings)
  const to = Math.max(...strings)
  // 間の弦が、それより低いフレット（＝人差し指より手前）なら、セーハにできない
  for (let i = from; i <= to; i++) if (frets[i] >= 0 && frets[i] < fret) return null
  return { fret, from, to }
}

function guessFingers(frets: number[], barre: Voicing['barre']): number[] {
  // 目安の指番号：セーハは人差し指(1)、残りは低いフレット順に 2,3,4
  const out = frets.map(() => 0)
  const rest: [number, number][] = []
  frets.forEach((f, i) => {
    if (f <= 0) return
    if (barre && f === barre.fret && i >= barre.from && i <= barre.to) out[i] = 1
    else rest.push([f, i])
  })
  rest.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let finger = barre ? 2 : 1
  for (const [, i] of rest) out[i] = Math.min(4, finger++)
  return out
}

function buildBarre(shape: Shape | undefined, rootFret: number, kind: 'barre-6' | 'barre-5', label: string): Voicing | null {
  if (!shape) return null
  const frets = fromShape(shape, rootFret)
  if (!frets) return null
  if (Math.max(...frets) > 15) return null
  const barre = barreInfo(frets, rootFret)
  if (rootFret === 0) return mk(frets, guessFingers(frets, null), kind, label, null)
  return mk(frets, guessFingers(frets, barre), kind, label, barre)
}

// ルートがその弦の上で何フレットか
function rootFretOn(openString: number, rootPc: number): number {
  return (rootPc - openString + 12) % 12
}

export interface FingeringResult {
  chord: string // 求められたコード名
  usedChord: string // 実際に図にしたコード名（表にないときは近い形）
  substituted: boolean // 近い形で代用したか
  voicings: Voicing[]
}

export function voicingsFor(label: string): FingeringResult {
  const p = parseChord(label)
  if (!p) return { chord: label, usedChord: label, substituted: false, voicings: [] }
  let quality = p.quality
  let substituted = false
  if (!chordTones(p.root, quality)) {
    // 知らない種類は、近い基本形で代用する（9thなどは7、それ以外はメジャー/マイナー）
    const minor = /^m(?!aj)/.test(quality)
    const seventh = /^(9|11|13)/.test(quality) || /^m(9|11|13)/.test(quality)
    quality = minor ? (seventh ? 'm7' : 'm') : seventh ? '7' : ''
    substituted = true
  }
  const root = p.root
  const r = rootPitchClass(root)!
  const out: Voicing[] = []
  const add = (v: Voicing | null) => {
    if (v && !out.some((x) => x.key === v.key)) out.push(v)
  }

  // オープン：表は # 表記なので、フラット表記のルート（Bb など）は同じ音の # に直して探す
  const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][r]
  const open = OPEN[sharp + quality] ?? OPEN[root + quality]
  if (open) {
    const frets = parseFrets(open.frets)
    const fingers = open.fingers ? Array.from(open.fingers).map(Number) : guessFingers(frets, null)
    add(mk(frets, fingers, 'open', 'オープン（基本の形）', null))
  }

  const f6 = rootFretOn(OPEN_STRINGS[0], r)
  const f5 = rootFretOn(OPEN_STRINGS[1], r)
  const b6 = buildBarre(SHAPE_6[quality], f6, 'barre-6', f6 === 0 ? '6弦ルート' : '6弦ルート（セーハ）')
  const b5 = buildBarre(SHAPE_5[quality], f5, 'barre-5', f5 === 0 ? '5弦ルート' : '5弦ルート（セーハ）')
  // 低いフレットの形を先に
  const bars = [b6, b5].filter((v): v is Voicing => !!v).sort((a, b) => a.baseFret - b.baseFret)
  bars.forEach(add)
  // 5弦ルートは、1オクターブ上（12フレット高い）も使えるが、押さえにくいので出さない
  return { chord: label, usedChord: root + quality, substituted, voicings: out }
}

// 保存してある選択（key）に合う候補を探す。なければ先頭
export function pickVoicing(result: FingeringResult, savedKey: string | undefined): { voicing: Voicing | null; index: number } {
  if (result.voicings.length === 0) return { voicing: null, index: -1 }
  const i = savedKey ? result.voicings.findIndex((v) => v.key === savedKey) : -1
  const idx = i >= 0 ? i : 0
  return { voicing: result.voicings[idx], index: idx }
}
