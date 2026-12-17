import { useState } from 'react'
import { playAudio, seekTo } from '../audio/audioSession'
import { QUALITY_OPTIONS, ROOT_OPTIONS, formatChord, parseChord } from '../chords/chordNames'
import type { ChordDisplayMode } from '../chords/chordNames'
import { isLowConfidence } from '../chords/segmentsEdit'
import type { ChordSegmentData } from '../data/types'
import { formatClock } from '../utils/time'

interface Props {
  seg: ChordSegmentData
  mode: ChordDisplayMode
  canPlay: boolean // 音声が読み込めているか
  onChange: (label: string) => void
  onDelete: () => void
}

// コード区間の1行：時間・コード名・確からしさ。タップで修正できる
export default function SegmentRow({ seg, mode, canPlay, onChange, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const parsed = parseChord(seg.label)
  const [root, setRoot] = useState(parsed?.root ?? 'C')
  const [quality, setQuality] = useState(parsed?.quality ?? '')
  const low = isLowConfidence(seg)

  function jump() {
    seekTo(seg.start)
    void playAudio()
  }

  function save(label: string) {
    onChange(label)
    setEditing(false)
  }

  return (
    <li className={`seg${low ? ' seg-low' : ''}`}>
      <div className="seg-main">
        <button className="btn btn-small seg-time" onClick={jump} disabled={!canPlay} title="この位置から再生">
          ▶ {formatClock(seg.start)}–{formatClock(seg.end)}
        </button>
        <button className="seg-chord" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          {formatChord(seg.label, mode)}
        </button>
        <span className="seg-meta">
          {seg.edited ? (
            <span className="badge badge-ok">修正済み</span>
          ) : seg.confidence !== null ? (
            <>
              <span className="hint">確からしさ {Math.round(seg.confidence * 100)}%</span>
              {low && <span className="badge badge-warn">要確認</span>}
            </>
          ) : null}
        </span>
      </div>

      {editing && (
        <div className="seg-edit">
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
          <div className="song-actions">
            <button className="btn btn-primary btn-small" onClick={() => save(root + quality)}>
              このコードにする（{root + quality}）
            </button>
            <button className="btn btn-small" onClick={() => save('N.C.')}>
              N.C.（コードなし）にする
            </button>
            <button className="btn btn-small" onClick={onDelete}>
              この区間を削除
            </button>
            <button className="btn btn-small" onClick={() => setEditing(false)}>
              閉じる
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
