import { useState } from 'react'
import { playAudio, seekTo, useAudioSession } from '../audio/audioSession'
import { manualCount, recompute } from '../align/alignEdit'
import { formatChord } from '../chords/chordNames'
import { getSong, setAlignment, setPlacements, useSongStoreVersion } from '../data/songStore'
import { cleanPlacements } from '../lyrics/lyricsEdit'
import { calibrationAnchors, hasCorrections } from '../align/calibrate'
import { mergePlacements, placeChords } from '../place/autoPlace'
import { useChordDisplayMode } from '../settings/displaySettings'
import { formatClockTenths } from '../utils/time'

// コードの自動配置：コード解析の結果と、歌詞の時間から、歌詞の上にコードを仮に置く
export default function PlacementPanel({ songId }: { songId: string }) {
  useSongStoreVersion()
  const audio = useAudioSession()
  const mode = useChordDisplayMode()
  const song = getSong(songId)
  const [headEvery, setHeadEvery] = useState(true)
  const [message, setMessage] = useState<string | null>(null)
  if (!song) return null

  const lyric = song.lines.filter((l) => l.kind === 'lyric')
  const hasAnalysis = !!song.analysis && song.analysis.segments.length > 0
  const autoPlacements = song.placements.filter((p) => p.source === 'auto')
  const canPlay = audio.songId === songId && audio.status === 'ready'
  const lineById = new Map(song.lines.map((l) => [l.id, l]))

  function run() {
    const s = song!
    if (!s.analysis) return
    const duration = s.analysis.durationSec
    // 歌詞の時間が未推定なら、ここで自動推定する（手で合わせた時間があれば、それを使う）
    const alignment = s.alignment ?? recompute(s, new Map(), duration)
    if (!alignment) {
      setMessage('歌詞の時間を推定できませんでした。歌詞があるか確認してください。')
      return
    }
    const starts = new Map(alignment.entries.map((e) => [e.lineId, e.start]))
    const result = placeChords({ lines: s.lines, starts, segments: s.analysis.segments, duration, headEveryLine: headEvery })
    const merged = cleanPlacements(s.lines, mergePlacements(s.placements, result.placements)).placements
    if (!s.alignment) setAlignment(songId, alignment)
    setPlacements(songId, merged)
    setMessage(
      `コードを ${result.placements.length} 個、歌詞の上に置きました。` +
        (result.linesWithoutTime > 0 ? `（時間が分からず置けなかった行：${result.linesWithoutTime}）` : ''),
    )
  }

  // 手で直したコードの位置から、歌詞の時間を合わせ直して、自動配置もやり直す
  function calibrate() {
    const s = song!
    if (!s.analysis) return
    const duration = s.analysis.durationSec
    const { anchors, added } = calibrationAnchors(s)
    const alignment = recompute(s, anchors, duration)
    if (!alignment) return
    const starts = new Map(alignment.entries.map((e) => [e.lineId, e.start]))
    const result = placeChords({ lines: s.lines, starts, segments: s.analysis.segments, duration, headEveryLine: headEvery })
    setAlignment(songId, alignment)
    setPlacements(songId, cleanPlacements(s.lines, mergePlacements(s.placements, result.placements)).placements)
    setMessage(
      `直したコードの位置から、${added} 行の時間を合わせ直しました。自動で置いたコードも、やり直しました（手で置いたコードは、そのままです）。`,
    )
  }

  function clearAuto() {
    setPlacements(songId, song!.placements.filter((p) => p.source !== 'auto'))
    setMessage('自動で置いたコードを消しました（手で置いたコードは残しています）。')
  }

  const rows = song.lines
    .filter((l) => l.kind === 'lyric')
    .map((l) => ({ line: l, items: song.placements.filter((p) => p.lineId === l.id).sort((a, b) => a.offset - b.offset) }))
    .filter((r) => r.items.length > 0)

  return (
    <div className="card stack">
      <h2 style={{ fontSize: '1rem' }}>コードの自動配置</h2>
      {!hasAnalysis ? (
        <p className="hint">
          先に、コード解析が必要です。<a href={`#/analyze/${encodeURIComponent(songId)}`}>コード解析へ</a>
        </p>
      ) : lyric.length === 0 ? (
        <p className="hint">歌詞がありません。「歌詞・見出しを編集する」から入れてください。</p>
      ) : (
        <>
          <p className="hint">
            コード解析の結果と、歌詞の各行の開始時間から、歌詞の上にコードを仮に置きます。
            {manualCount(song.alignment) === 0 && (
              <>
                {' '}歌詞の時間が、まだ推定のままです。先に
                <a href={`#/align/${encodeURIComponent(songId)}`}>歌詞の時間合わせ</a>
                で、最初の行と各セクションの先頭を合わせると、位置が良くなります。
              </>
            )}
          </p>
          <label className="player-field">
            <input type="checkbox" checked={headEvery} onChange={(e) => setHeadEvery(e.target.checked)} />
            行の頭にも、毎回コードを書く
          </label>
          <div className="song-actions">
            <button className="btn btn-primary" onClick={run}>
              {autoPlacements.length > 0 ? 'もう一度、自動配置する' : 'コードを歌詞に自動配置する'}
            </button>
            {hasCorrections(song) && (
              <button className="btn btn-small" onClick={calibrate}>
                直したコードの位置から、歌詞の時間を合わせ直す
              </button>
            )}
            {autoPlacements.length > 0 && (
              <button className="btn btn-small" onClick={clearAuto}>
                自動配置を消す
              </button>
            )}
          </div>
          {message && <p aria-live="polite">{message}</p>}
          <p className="hint">
            やり直すと、自動で置いたコードだけが入れ替わります。手で置いた・直したコードは残ります。破線の下線が付いたコードは、解析の確からしさが低いものです。
            イントロや間奏など、歌詞のない部分のコードは置きません。コードをドラッグで直したあとに「直したコードの位置から、歌詞の時間を合わせ直す」を押すと、直した位置を手がかりに、ほかの行の時間も良くなります。
          </p>
        </>
      )}

      {rows.length > 0 && (
        <details>
          <summary>配置の確認（コードが変わる時間と、歌詞の位置）</summary>
          <ul className="place-list">
            {rows.map(({ line, items }) => (
              <li key={line.id}>
                <div className="place-line">{line.text}</div>
                <div className="song-actions">
                  {items.map((p) => {
                    const chars = Array.from(lineById.get(p.lineId)?.text ?? '')
                    return (
                      <button
                        key={p.id}
                        className="btn btn-small"
                        disabled={!canPlay || p.time === undefined}
                        onClick={() => {
                          if (p.time === undefined) return
                          seekTo(Math.max(0, p.time - 0.5))
                          void playAudio()
                        }}
                        title={p.time === undefined ? '時間の記録がありません（手で置いたコード）' : 'この位置から再生'}
                      >
                        {p.time !== undefined ? `▶ ${formatClockTenths(p.time)} ` : ''}
                        {formatChord(p.chord, mode)}（{p.offset + 1}文字目「{chars[p.offset] ?? ''}」）
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
