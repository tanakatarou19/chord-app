// 曲データの型（STEP 1では仮のもの。保存形式はSTEP 9で、バージョン管理も含めて確定します）

export type LineKind = 'lyric' | 'section' | 'blank'

// 歌詞の1行。コードの位置は、画面上の座標ではなく「行ID＋行内の文字位置」で持つ
export interface LyricLine {
  id: string
  kind: LineKind
  text: string // kind が section のときは、見出し（例: Verse 1）
}

export interface ChordPlacement {
  id: string
  lineId: string
  offset: number // 行内の何文字目か（0から。サロゲートペアは1文字として数える）
  chord: string
}

export type SaveState = 'sample' | 'unsaved'

export interface Song {
  id: string
  title: string
  key: string | null
  capo: number
  updatedAt: string // ISO形式の日時
  saveState: SaveState
  audioFileName: string | null
  lines: LyricLine[]
  placements: ChordPlacement[]
}
