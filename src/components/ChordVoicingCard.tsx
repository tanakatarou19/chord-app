// 1つのコードの押さえ方を出す部品：図、候補の切り替え、代用の注意書き
import { useMemo } from 'react'
import { pickVoicing, voicingsFor } from '../chords/fingerings'
import { setFingering } from '../data/songStore'
import ChordDiagram from './ChordDiagram'

export default function ChordVoicingCard({
  songId,
  chord,
  displayName,
  saved,
  size = 120,
  compact = false,
  caption,
}: {
  songId: string
  chord: string // 実際のコード名（Em7 など。表示設定にかかわらず元の名前）
  displayName: string
  saved: string | undefined
  size?: number
  compact?: boolean // 横並びの小さい表示（画面の上に固定する用）
  caption?: string // 移調・カポのときの説明（元のコード／鳴るコード／押さえる形）
}) {
  const result = useMemo(() => voicingsFor(chord), [chord])
  const { voicing, index } = pickVoicing(result, saved)
  const n = result.voicings.length

  function go(delta: number) {
    const next = result.voicings[(index + delta + n) % n]
    setFingering(songId, chord, next.key)
  }

  if (!voicing) {
    return (
      <div className="voicing-card">
        <strong>{displayName}</strong>
        <p className="hint">このコードの押さえ方は、表示できません。</p>
      </div>
    )
  }
  const switcher = n > 1 && (
    <div className="voicing-switch">
      <button className="btn btn-small" onClick={() => go(-1)} aria-label="前の押さえ方">
        ‹
      </button>
      <span>
        {index + 1} / {n}
      </span>
      <button className="btn btn-small" onClick={() => go(1)} aria-label="次の押さえ方">
        ›
      </button>
    </div>
  )
  if (compact) {
    return (
      <div className="voicing-compact">
        <ChordDiagram voicing={voicing} name={displayName} size={size} />
        <div className="voicing-compact-text">
          <strong className="voicing-name">{displayName}</strong>
          <div className="voicing-kind">{voicing.label}</div>
          {caption && <div className="voicing-caption">{caption}</div>}
          {result.substituted && <div className="hint voicing-sub">近い形「{result.usedChord}」を表示</div>}
          {switcher}
        </div>
      </div>
    )
  }
  return (
    <div className="voicing-card">
      <strong className="voicing-name">{displayName}</strong>
      <ChordDiagram voicing={voicing} name={displayName} size={size} />
      <div className="voicing-kind">{voicing.label}</div>
      {result.substituted && (
        <p className="hint voicing-sub">
          「{chord}」の図は用意していないので、近い形「{result.usedChord}」の押さえ方を出しています。
        </p>
      )}
      {switcher}
    </div>
  )
}
