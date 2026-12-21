import { useEffect, useRef, useState } from 'react'
import { QUALITY_OPTIONS, ROOT_OPTIONS, formatChord, type ChordDisplayMode } from '../chords/chordNames'
import type { ChordPlacement, LyricLine } from '../data/types'
import type { Selection } from './ChordSheet'

interface Props {
  lines: LyricLine[]
  placements: ChordPlacement[]
  selection: Selection
  candidates: string[] // 選びやすいコードの候補（その曲でよく出るコードなど）
  mode: ChordDisplayMode
  onAdd: (chord: string) => void
  onRename: (chord: string) => void
  onDelete: () => void
  onNudge: (dir: -1 | 1) => void
  onClose: () => void
}

function ChordPicker({ candidates, current, mode, onPick }: { candidates: string[]; current?: string; mode: ChordDisplayMode; onPick: (c: string) => void }) {
  const [root, setRoot] = useState('C')
  const [quality, setQuality] = useState('')
  return (
    <div className="stack">
      <div className="chip-row">
        {candidates.map((c) => (
          <button key={c} className={`btn btn-small chip${c === current ? ' btn-primary' : ''}`} onClick={() => onPick(c)}>
            {formatChord(c, mode)}
          </button>
        ))}
      </div>
      <details>
        <summary>ほかのコードを選ぶ（ルート・種類を指定）</summary>
        <div style={{ marginTop: 8 }}>
      <div className="song-actions">
          <label className="player-field">
            ルート
            <select value={root} onChange={(e) => setRoot(e.target.value)}>
              {ROOT_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="player-field">
            種類
            <select value={quality} onChange={(e) => setQuality(e.target.value)}>
              {QUALITY_OPTIONS.map((q) => (
                <option key={q.value} value={q.value}>
                  {q.text}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-small btn-primary" onClick={() => onPick(root + quality)}>
            {root + quality} にする
          </button>
        </div>
          </div>
      </details>
    </div>
  )
}

// 要素の高さを見張る（パネルの高さが変わっても、歌詞の位置がずれないように、場所を確保する）
function useHeight(ref: React.RefObject<HTMLElement | null>): number {
  const [h, setH] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setH(el.offsetHeight))
    ro.observe(el)
    setH(el.offsetHeight)
    return () => ro.disconnect()
  }, [ref])
  return h
}

// コード編集の操作パネル。画面の下（再生バーの上）に固定で出す。
// 歌詞の流れの中に入れると、コードを選んだ瞬間にパネルが伸びて歌詞がずれ、指でつかんだコードが逃げてしまうため。
export default function ChordEditPanel(props: Props) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const sheetH = useHeight(sheetRef)
  const [playerH, setPlayerH] = useState(0)
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.player')
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setPlayerH(el.offsetHeight))
    ro.observe(el)
    setPlayerH(el.offsetHeight)
    return () => ro.disconnect()
  }, [])
  return (
    <>
      <div className="edit-sheet" ref={sheetRef} style={{ bottom: playerH }}>
        <ChordEditPanelBody {...props} />
      </div>
      <div style={{ height: sheetH }} aria-hidden="true" />
    </>
  )
}

function ChordEditPanelBody(props: Props) {
  const { lines, placements, selection, candidates, mode, onAdd, onRename, onDelete, onNudge, onClose } = props
  const [renaming, setRenaming] = useState(false)
  const lyric = lines.filter((l) => l.kind === 'lyric')
  const where = (lineId: string, offset: number) => {
    const idx = lyric.findIndex((l) => l.id === lineId)
    const ch = Array.from(lyric[idx]?.text ?? '')[offset] ?? ''
    return `${idx + 1}行目 ${offset + 1}文字目「${ch}」`
  }
  const chord = selection?.type === 'chord' ? placements.find((p) => p.id === selection.id) : undefined

  return (
    <div className="stack" aria-live="polite">
      {!selection || (selection.type === 'chord' && !chord) ? (
        <p className="hint">
          編集モードです。<b>コードをタップ</b>で選択、<b>指やマウスでドラッグ</b>で移動できます。<b>歌詞の文字をタップ</b>すると、そこにコードを追加できます。
        </p>
      ) : selection.type === 'caret' ? (
        <>
          <strong>{where(selection.lineId, selection.offset)} にコードを追加</strong>
          <ChordPicker candidates={candidates} mode={mode} onPick={onAdd} />
          <div className="song-actions">
            <button className="btn btn-small" onClick={onClose}>
              やめる
            </button>
          </div>
        </>
      ) : chord ? (
        <>
          <strong>
            選択中：{formatChord(chord.chord, mode)}（{where(chord.lineId, chord.offset)}）
          </strong>
          <div className="song-actions">
            <button className="btn btn-small" onClick={() => onNudge(-1)} aria-label="1文字左へ">
              ◀ 1文字左
            </button>
            <button className="btn btn-small" onClick={() => onNudge(1)} aria-label="1文字右へ">
              1文字右 ▶
            </button>
            <button className="btn btn-small" onClick={() => setRenaming((v) => !v)}>
              コード名を変える
            </button>
            <button className="btn btn-small" onClick={onDelete}>
              削除
            </button>
            <button className="btn btn-small" onClick={onClose}>
              選択をやめる
            </button>
          </div>
          {renaming && (
            <ChordPicker
              candidates={candidates}
              current={chord.chord}
              mode={mode}
              onPick={(c) => {
                onRename(c)
                setRenaming(false)
              }}
            />
          )}
        </>
      ) : null}
    </div>
  )
}
