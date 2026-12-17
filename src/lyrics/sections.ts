// セクション見出し（[Verse 1] など）の認識
// 認識できる見出しの一覧は STANDARD_SECTIONS。認識できない見出しも、見出しとしては扱い、手で直せるようにする。

export const STANDARD_SECTIONS = [
  'Intro', 'Verse 1', 'Verse 2', 'Verse 3', 'Pre-Chorus', 'Chorus', 'Post-Chorus', 'Bridge',
  'Interlude', 'Instrumental', 'Solo', 'Last Chorus', 'Outro',
  'イントロ', 'Aメロ', 'Bメロ', 'サビ', 'Cメロ', '大サビ', 'ラスサビ', '間奏', 'アウトロ',
] as const

const ENGLISH = /^(intro|verse|pre[\s-]?chorus|chorus|post[\s-]?chorus|bridge|interlude|instrumental|solo|guitar solo|hook|refrain|break|drop|outro|ending|last chorus|final chorus|final verse|spoken|rap)(\s*\d+)?(\s*[a-z])?(\s*[-:–—(].*)?$/i
const JAPANESE = /^(\d+番)?\s*(イントロ|[A-CＡ-Ｃa-c]メロ|(大|ラス|落ち)?サビ|間奏|アウトロ|エンディング|ブリッジ|ソロ)\s*[\d０-９]*\s*([-:：（(].*)?$/

// 見出しの文字（括弧は除いたもの）が、認識できる見出しか
export function isRecognizedSection(text: string): boolean {
  const t = text.trim()
  return t !== '' && (ENGLISH.test(t) || JAPANESE.test(t))
}

// 1行が見出しなら、見出しの文字を返す（そうでなければ null）
// ・[ ] ［ ］ 【 】 で囲まれた行は、必ず見出し
// ・( ) （ ） で囲まれた行は、認識できる見出しのときだけ見出し（「(ooh)」のような歌詞を誤認しないため）
// ・括弧なしでも、「Chorus:」のように認識できる見出し＋コロンなら見出し
export function parseHeading(row: string): string | null {
  const t = row.trim()
  const bracket = /^[[［【](.+?)[\]］】]$/.exec(t)
  if (bracket) return bracket[1].trim()
  const paren = /^[(（](.+?)[)）]$/.exec(t)
  if (paren && isRecognizedSection(paren[1])) return paren[1].trim()
  const colon = /^(.+?)\s*[:：]$/.exec(t)
  if (colon && isRecognizedSection(colon[1])) return colon[1].trim()
  return null
}
