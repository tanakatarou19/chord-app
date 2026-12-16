import { loadAudio, useAudioSession } from '../audio/audioSession'
import { formatClock } from '../utils/time'

interface Props {
  songId: string
  savedFileName: string | null // 曲データに控えてある、元のファイル名（音声そのものではない）
}

// 編集画面の上部にある「音声ファイル」の欄
export default function AudioPicker({ songId, savedFileName }: Props) {
  const s = useAudioSession()
  const mine = s.songId === songId

  function onSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) loadAudio(songId, file)
    e.target.value = '' // 同じファイルをもう一度選べるようにする
  }

  const hasAudio = mine && s.status === 'ready'
  return (
    <div className="card audio-card">
      <div className="audio-line">
        <strong>音声ファイル</strong>
        {!mine && <span className="hint">未選択</span>}
        {mine && s.status === 'loading' && <span className="hint">読み込み中…</span>}
        {hasAudio && (
          <span className="audio-name">
            {s.fileName}
            {s.duration > 0 && `（${formatClock(s.duration)}）`}
          </span>
        )}
      </div>

      {mine && s.status === 'error' && s.errorMessage && <p className="error-text">{s.errorMessage}</p>}
      {!mine && savedFileName && (
        <p className="hint">この曲で使った音声ファイル：{savedFileName}（もう一度選んでください）</p>
      )}

      <label className="btn btn-small" style={{ marginTop: 8 }}>
        {hasAudio ? '別のファイルを選ぶ' : '音声ファイルを選ぶ（MP3 / WAV）'}
        <input
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          onChange={onSelect}
          style={{ display: 'none' }}
        />
      </label>
      <p className="hint">
        音声ファイルは、この端末の中で再生するだけで、アプリには保存されません。アプリを開き直したときは、もう一度選んでください。
      </p>
    </div>
  )
}
