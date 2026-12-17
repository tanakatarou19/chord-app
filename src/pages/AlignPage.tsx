import { useEffect, useState } from 'react'
import { getCurrentTime, playAudio, pauseAudio, seekTo, useAudioSession } from '../audio/audioSession'
import { clearManual, manualAnchors, manualCount, recompute, setManual } from '../align/alignEdit'
import PageHeader from '../components/PageHeader'
import PlayerBar from '../components/PlayerBar'
import { getSong, setAlignment, useSongStoreVersion } from '../data/songStore'
import { formatClock, formatClockTenths } from '../utils/time'

const DELAYS = [0, 0.2, 0.3, 0.5]

export default function AlignPage({ songId }: { songId: string }) {
  useSongStoreVersion()
  const audio = useAudioSession()
  const song = getSong(songId)
  const [cursor, setCursor] = useState(0) // タップモードで、次に合わせる行（歌詞の行の通し番号）
  const [delay, setDelay] = useState(0.3)

  useEffect(() => () => pauseAudio(), [])

  if (!song) {
    return (
      <>
        <PageHeader title="曲が見つかりません" backHref="#/" />
        <main className="page-body stack">
          <p>この曲のデータが見つかりません。ページを読み込み直すと、新しく作った曲は消えてしまいます（保存はSTEP 9で対応します）。</p>
          <a className="btn btn-primary" href="#/">
            曲一覧へ戻る
          </a>
        </main>
      </>
    )
  }

  const hasAudio = audio.songId === songId && audio.status === 'ready'
  const duration = hasAudio && audio.duration > 0 ? audio.duration : (song.analysis?.durationSec ?? song.alignment?.durationSec ?? 0)
  const lyricLines = song.lines.filter((l) => l.kind === 'lyric')
  const entries = new Map((song.alignment?.entries ?? []).map((e) => [e.lineId, e]))
  const manual = manualCount(song.alignment)
  const nowTime = hasAudio ? audio.currentTime : -1
  let currentId: string | null = null
  if (hasAudio && audio.playing) {
    for (const l of lyricLines) {
      const e = entries.get(l.id)
      if (e && e.start <= nowTime) currentId = l.id
    }
  }

  function apply(next: ReturnType<typeof recompute>) {
    setAlignment(songId, next)
  }

  function runAuto() {
    if (duration <= 0) return
    apply(recompute(song!, manualAnchors(song!.alignment), duration))
  }

  function resetAll() {
    if (manual > 0 && !window.confirm(`手で合わせた ${manual} 行の時間も消して、最初から推定し直します。続けますか？`)) return
    apply(recompute(song!, new Map(), duration))
  }

  function setAt(lineId: string, t: number) {
    apply(setManual(song!, lineId, t, duration))
  }

  function tap() {
    const line = lyricLines[cursor]
    if (!line || !hasAudio) return
    setAt(line.id, Math.max(0, getCurrentTime() - delay))
    setCursor(Math.min(cursor + 1, lyricLines.length))
  }

  const target = lyricLines[cursor]

  return (
    <>
      <PageHeader title="歌詞の時間合わせ" backHref={`#/song/${encodeURIComponent(songId)}`} />
      <main className="page-body stack">
        <h2 style={{ fontSize: '1.05rem' }}>{song.title}</h2>

        {lyricLines.length === 0 ? (
          <div className="card stack">
            <p>歌詞がありません。編集画面の「歌詞・見出しを編集する」から、歌詞を入れてください。</p>
          </div>
        ) : duration <= 0 ? (
          <div className="card stack">
            <p>曲の長さが分かりません。編集画面で音声ファイルを選ぶか、コード解析をしてから、もう一度開いてください。</p>
            <a className="btn" href={`#/song/${encodeURIComponent(songId)}`}>
              編集画面へ
            </a>
          </div>
        ) : (
          <>
            <div className="card stack">
              <strong>1. 自動で推定する</strong>
              <p className="hint">
                歌詞の長さと、コードの変わり目から、各行の開始時間をおおよそ推定します（AIで歌声を聞き取る方式ではないため、ずれることがあります）。
                手で合わせた行は動かさず、その前後を割り振り直します。
              </p>
              <div className="song-actions">
                <button className="btn btn-primary" onClick={runAuto}>
                  {song.alignment ? '自動推定をやり直す（手動の時間は残す）' : '自動で推定する'}
                </button>
                {song.alignment && (
                  <button className="btn btn-small" onClick={resetAll}>
                    すべて最初からやり直す
                  </button>
                )}
              </div>
              {!song.analysis && <p className="hint">コード解析をしておくと、コードの変わり目に合わせられるため、少し正確になります。</p>}
            </div>

            <div className="card stack">
              <strong>2. 再生しながら、時間を合わせる（タップ）</strong>
              <p className="hint">
                曲を再生して、歌い出しに合わせてボタンを押すと、その行の時間になります。押した行より前後の行は、自動で割り振り直されます。
                少なくとも「最初の行」と「最後の行」を合わせると、全体が大きく良くなります。速度を下げる（×0.75など）と押しやすくなります。
              </p>
              {hasAudio ? (
                <>
                  <p className="target-line">
                    次に合わせる行：<strong>{target ? `${cursor + 1}行目「${target.text}」` : '（最後まで合わせました）'}</strong>
                  </p>
                  <div className="song-actions">
                    <button className="btn btn-primary tap-btn" onClick={tap} disabled={!target}>
                      ここから歌い出し！
                    </button>
                    <button className="btn btn-small" onClick={() => setCursor(Math.max(0, cursor - 1))} disabled={cursor === 0}>
                      1行戻る
                    </button>
                    <button className="btn btn-small" onClick={() => setCursor(Math.min(cursor + 1, lyricLines.length))} disabled={!target}>
                      この行を飛ばす
                    </button>
                  </div>
                  <label className="player-field">
                    押すのが遅れる分の補正
                    <select value={delay} onChange={(e) => setDelay(Number(e.target.value))}>
                      {DELAYS.map((d) => (
                        <option key={d} value={d}>
                          {d === 0 ? 'なし' : `${d}秒`}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <p className="hint">音声ファイルが読み込まれていません。編集画面の「音声ファイル」で選んでから、もう一度開いてください。</p>
              )}
            </div>

            <div className="card stack">
              <strong>3. 各行の時間（直すところだけ直す）</strong>
              <p className="hint">
                「手動」は手で合わせた行、「自動」は推定した行です。「要確認」は、手で合わせた行から遠く、ずれている可能性が高い行です。
                {song.alignment && `　手動 ${manual}行／全${lyricLines.length}行`}
              </p>
            </div>

            <ul className="align-list">
              {song.lines.map((l, idx) => {
                if (l.kind === 'section') return (
                  <li key={l.id} className="align-section">
                    <span className="section-label">{l.text}</span>
                  </li>
                )
                if (l.kind !== 'lyric') return null
                const e = entries.get(l.id)
                const lyricIdx = lyricLines.findIndex((x) => x.id === l.id)
                const prev = lyricIdx > 0 ? entries.get(lyricLines[lyricIdx - 1].id) : undefined
                const backwards = e && prev && e.start < prev.start - 0.05
                return (
                  <li key={l.id + idx} className={`align-row${l.id === currentId ? ' align-now' : ''}${e?.uncertain ? ' seg-low' : ''}`}>
                    <div className="align-main">
                      <button
                        className="btn btn-small seg-time"
                        disabled={!e || !hasAudio}
                        onClick={() => {
                          if (!e) return
                          seekTo(e.start)
                          void playAudio()
                        }}
                        title="この位置から再生"
                      >
                        ▶ {e ? formatClockTenths(e.start) : '--:--'}
                      </button>
                      <span className="align-text">{l.text}</span>
                    </div>
                    <div className="seg-meta">
                      {e?.source === 'manual' && <span className="badge badge-ok">手動</span>}
                      {e?.source === 'auto' && <span className="hint">自動</span>}
                      {e?.uncertain && <span className="badge badge-warn">要確認</span>}
                      {!e && <span className="hint">未推定</span>}
                      {backwards && <span className="badge badge-warn">前の行より前</span>}
                    </div>
                    <div className="song-actions">
                      <button className="btn btn-small" disabled={!hasAudio} onClick={() => setAt(l.id, getCurrentTime())}>
                        今の位置にする
                      </button>
                      <button className="btn btn-small" disabled={!e} onClick={() => e && setAt(l.id, e.start - 0.5)}>
                        −0.5秒
                      </button>
                      <button className="btn btn-small" disabled={!e} onClick={() => e && setAt(l.id, e.start + 0.5)}>
                        ＋0.5秒
                      </button>
                      {e?.source === 'manual' && (
                        <button className="btn btn-small" onClick={() => apply(clearManual(song, l.id, duration))}>
                          手動を外す
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="hint">曲の長さ：{formatClock(duration)}。この結果はメモリ上だけで、保存は STEP 9 で対応します。</p>
          </>
        )}
      </main>
      <PlayerBar songId={songId} />
    </>
  )
}
