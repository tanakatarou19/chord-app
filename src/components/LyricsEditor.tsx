import { useState } from 'react'
import { getSong, setSongLines, useSongStoreVersion } from '../data/songStore'
import type { LyricLine } from '../data/types'
import { cleanPlacements, linesToText, newLineId, placementsOnLines, reconcileLines } from '../lyrics/lyricsEdit'
import { STANDARD_SECTIONS, isRecognizedSection } from '../lyrics/sections'

// 歌詞の編集：「行ごとに編集」と「まとめて編集（貼り付け）」の2通り
export default function LyricsEditor({ songId }: { songId: string }) {
  useSongStoreVersion()
  const song = getSong(songId)
  const [mode, setMode] = useState<'lines' | 'text'>('lines')
  const [draft, setDraft] = useState('')
  if (!song) return null
  const lines = song.lines

  function confirmDrop(dropped: number): boolean {
    return dropped === 0 || window.confirm(`この変更で、歌詞の上のコード ${dropped} 個が外れます。続けますか？`)
  }

  function apply(next: LyricLine[], coalesceKey?: string) {
    const { dropped } = cleanPlacements(next, song!.placements)
    if (!confirmDrop(dropped)) return
    setSongLines(songId, next, coalesceKey)
  }

  function setLine(id: string, patch: Partial<LyricLine>) {
    apply(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)), 'text' in patch ? `text:${id}` : undefined)
  }

  function changeKind(l: LyricLine, kind: LyricLine['kind']) {
    setLine(l.id, { kind, text: kind === 'blank' ? '' : kind === 'section' && l.kind !== 'section' ? 'Verse 1' : l.text })
  }

  function addBelow(index: number) {
    const next = lines.slice()
    next.splice(index + 1, 0, { id: newLineId(), kind: 'lyric', text: '' })
    apply(next)
  }

  function remove(l: LyricLine) {
    if (placementsOnLines(song!.placements, new Set([l.id])) > 0 && !window.confirm('この行には、コードが置かれています。行を削除すると、コードも消えます。続けますか？')) return
    setSongLines(songId, lines.filter((x) => x.id !== l.id))
  }

  function openText() {
    setDraft(linesToText(lines))
    setMode('text')
  }

  function applyText() {
    const next = reconcileLines(lines, draft)
    const { dropped } = cleanPlacements(next, song!.placements)
    if (!confirmDrop(dropped)) return
    setSongLines(songId, next)
    setMode('lines')
  }

  return (
    <div className="stack">
      <div className="song-actions">
        <strong style={{ alignSelf: 'center' }}>歌詞の編集</strong>
        <button className={`btn btn-small${mode === 'lines' ? ' btn-primary' : ''}`} onClick={() => setMode('lines')}>
          行ごとに編集
        </button>
        <button className={`btn btn-small${mode === 'text' ? ' btn-primary' : ''}`} onClick={openText}>
          まとめて編集（貼り付け）
        </button>
      </div>

      {mode === 'text' ? (
        <>
          <textarea className="input" rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="歌詞のテキスト" />
          <p className="hint">
            [Verse 1] のように角括弧で囲んだ行は、見出しになります。変わらなかった行のコードは、そのまま残ります。
          </p>
          <div className="song-actions">
            <button className="btn btn-primary" onClick={applyText}>
              この内容を反映する
            </button>
            <button className="btn" onClick={() => setMode('lines')}>
              キャンセル
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">
            種類を「見出し」にすると、セクション名になります。名前は候補から選ぶか、自由に入力できます（認識できない名前は「未認識」と出ますが、見出しとして使えます）。
          </p>
          <datalist id="section-names">
            {STANDARD_SECTIONS.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <ul className="line-list">
            {lines.map((l, i) => (
              <li className="line-row" key={l.id}>
                <select value={l.kind} onChange={(e) => changeKind(l, e.target.value as LyricLine['kind'])} aria-label={`${i + 1}行目の種類`}>
                  <option value="lyric">歌詞</option>
                  <option value="section">見出し</option>
                  <option value="blank">空行</option>
                </select>
                {l.kind === 'blank' ? (
                  <span className="hint line-text">（空行）</span>
                ) : (
                  <input
                    className="input line-text"
                    type="text"
                    list={l.kind === 'section' ? 'section-names' : undefined}
                    value={l.text}
                    onChange={(e) => setLine(l.id, { text: e.target.value })}
                    aria-label={`${i + 1}行目`}
                  />
                )}
                {l.kind === 'section' && !isRecognizedSection(l.text) && <span className="badge badge-warn">未認識</span>}
                <button className="btn btn-small" onClick={() => addBelow(i)} aria-label={`${i + 1}行目の下に行を追加`}>
                  ＋行
                </button>
                <button className="btn btn-small" onClick={() => remove(l)} aria-label={`${i + 1}行目を削除`}>
                  削除
                </button>
              </li>
            ))}
          </ul>
          {lines.length === 0 && <p className="hint">歌詞がありません。「まとめて編集」から貼り付けてください。</p>}
        </>
      )}
    </div>
  )
}
