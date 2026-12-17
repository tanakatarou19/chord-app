// コード名の扱い：分解、簡略化（Em7 → Em など）、画面に出す形への変換
// 設定A「詳細」＝AIの答えのまま／設定B「かんたん」＝基本的な形に簡略化

export type ChordDisplayMode = 'detailed' | 'simple'

export const NO_CHORD_LABEL = 'N.C.'

export interface ParsedChord {
  root: string // C、C#、Bb など
  quality: string // 空、m、7、m7、maj7、dim、sus4 など
}

const ROOT_PATTERN = /^([A-G][#b]?)(.*)$/

// 「Em7」→ { root: 'E', quality: 'm7' }。コードでない（N.C.や?）ときは null
export function parseChord(label: string): ParsedChord | null {
  const m = ROOT_PATTERN.exec(label.trim())
  if (!m) return null
  return { root: m[1], quality: m[2] }
}

export function isNotChord(label: string): boolean {
  return parseChord(label) === null
}

// 簡略化の対応表：基本の形（メジャー・マイナー・7・dim・aug・sus）に寄せる
const SIMPLE_TABLE: Record<string, string> = {
  '': '',
  m: 'm',
  '7': '7',
  maj7: '',
  '6': '',
  m6: 'm',
  m7: 'm',
  mM7: 'm',
  dim: 'dim',
  dim7: 'dim',
  'm7(b5)': 'dim',
  aug: 'aug',
  sus2: 'sus2',
  sus4: 'sus4',
}

export function simplifyChord(label: string): string {
  const p = parseChord(label)
  if (!p) return label
  const q = SIMPLE_TABLE[p.quality]
  return p.root + (q ?? p.quality)
}

export function formatChord(label: string, mode: ChordDisplayMode): string {
  return mode === 'simple' ? simplifyChord(label) : label
}

// 手で直すときの選択肢
export const ROOT_OPTIONS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export const QUALITY_OPTIONS: { value: string; text: string }[] = [
  { value: '', text: 'メジャー（C）' },
  { value: 'm', text: 'マイナー（Cm）' },
  { value: '7', text: '7（C7）' },
  { value: 'm7', text: 'マイナー7（Cm7）' },
  { value: 'maj7', text: 'メジャー7（Cmaj7）' },
  { value: 'sus4', text: 'sus4（Csus4）' },
  { value: 'sus2', text: 'sus2（Csus2）' },
  { value: 'dim', text: 'dim（Cdim）' },
  { value: 'aug', text: 'aug（Caug）' },
  { value: '6', text: '6（C6）' },
  { value: 'm6', text: 'マイナー6（Cm6）' },
  { value: 'm7(b5)', text: 'm7(b5)' },
]
