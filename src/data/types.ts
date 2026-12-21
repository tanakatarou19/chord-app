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
  time?: number // 対応する音声の時間（秒）。自動配置のときに記録する
  source?: 'auto' | 'manual' // 自動で置いたコードか、手で置いた（直した）コードか。未指定は手で置いたもの
  uncertain?: boolean // 解析の確からしさが低いコード（要確認）
}

// 解析で見つかった「この時間は、このコード」という区間
export interface ChordSegmentData {
  id: string
  start: number // 秒
  end: number // 秒
  label: string // AIの答えのままの表記（例：Em7）。画面に出すときに、設定に応じて簡略化する
  confidence: number | null // AIの確からしさ（0〜1）。手で直したものは null
  edited: boolean // 手で直した区間か
}

export interface KeyCandidate {
  name: string // 例：G、Em
  score: number
}

export interface AnalysisData {
  analyzedAt: string // ISO形式の日時
  durationSec: number
  segments: ChordSegmentData[]
  keyCandidates: KeyCandidate[]
  key: string | null // 選ばれているキー
  timing: { decodeSec: number; loadSec: number; cqtSec: number; modelSec: number; heapMb: number | null }
}

// 歌詞の1行ごとの開始時間（歌詞と音声の時間対応）
export interface AlignEntry {
  lineId: string
  start: number // 秒
  source: 'auto' | 'manual' // 自動推定か、手で合わせた時間か
  uncertain: boolean // 推定の確かさが低い（要確認）
}

export interface AlignmentData {
  method: 'estimate-v1' // 軽量方式（歌詞の長さ・コードの変わり目・手動の時間から推定）
  updatedAt: string
  durationSec: number
  entries: AlignEntry[]
}

export type SaveState = 'sample' | 'unsaved' | 'saving' | 'saved' | 'error'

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
  analysis: AnalysisData | null // コード解析の結果（STEP 3。端末への保存はSTEP 9）
  alignment: AlignmentData | null // 歌詞の各行の開始時間（STEP 5）
  transpose?: number // 移調（半音。0＝そのまま）。元のコードは書き換えず、表示のときにずらす（STEP 8）
  fingerings?: Record<string, string> // コード名 → 選んだ押さえ方の目印（STEP 8）
}
