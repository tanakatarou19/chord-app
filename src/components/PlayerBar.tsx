import {
  PLAYBACK_RATES,
  seekBy,
  seekTo,
  setRate,
  setVolume,
  toggleAudio,
  useAudioSession,
} from '../audio/audioSession'
import { formatClock } from '../utils/time'

// 画面の下に固定される再生コントロール
export default function PlayerBar({ songId }: { songId: string }) {
  const s = useAudioSession()
  const mine = s.songId === songId
  const active = mine && s.status === 'ready'
  const duration = active ? s.duration : 0
  const time = active ? s.currentTime : 0

  return (
    <div className="player" aria-label="再生コントロール">
      <div className="player-row">
        <button className="btn btn-small" disabled={!active} onClick={() => seekBy(-5)} aria-label="5秒戻る">
          ⏪ 5秒
        </button>
        <button
          className="btn btn-primary player-play"
          disabled={!active}
          onClick={() => void toggleAudio()}
          aria-label={active && s.playing ? '一時停止' : '再生'}
        >
          {active && s.playing ? '⏸' : '▶'}
        </button>
        <button className="btn btn-small" disabled={!active} onClick={() => seekBy(5)} aria-label="5秒進む">
          5秒 ⏩
        </button>
        <span className="time">
          {formatClock(time)} / {duration > 0 ? formatClock(duration) : '--:--'}
        </span>
      </div>

      <input
        className="seek"
        type="range"
        min={0}
        max={duration > 0 ? duration : 1}
        step={0.1}
        value={Math.min(time, duration > 0 ? duration : 1)}
        disabled={!active || duration <= 0}
        onChange={(e) => seekTo(Number(e.target.value))}
        aria-label="再生位置"
      />

      <details className="player-more">
        <summary>音量・再生速度</summary>
        <div className="player-row" style={{ marginTop: 8 }}>
          <label className="player-field">
            音量
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="音量"
            />
          </label>
          <label className="player-field">
            速度
            <select value={s.rate} onChange={(e) => setRate(Number(e.target.value))} aria-label="再生速度">
              {PLAYBACK_RATES.map((r) => (
                <option key={r} value={r}>
                  ×{r}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>

      {!active && <p className="hint">音声ファイルを選ぶと、ここで再生できます。</p>}
      {mine && s.status === 'ready' && s.errorMessage && <p className="error-text">{s.errorMessage}</p>}
    </div>
  )
}
