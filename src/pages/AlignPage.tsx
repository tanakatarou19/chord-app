import { useEffect, useState } from 'react'
import { getCurrentTime, playAudio, pauseAudio, seekTo, useAudioSession } from '../audio/audioSession'
import { autoAlignRepeats, clearManual, manualAnchors, manualCount, recompute, setManual } from '../align/alignEdit'
import PageHeader from '../components/PageHeader'
import SongNotFound from '../components/SongNotFound'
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
  const [repeatMsg, setRepeatMsg] = useState('')
  const [sectionOnly, setSectionOnly] = useState(true) // 見出しの先頭の行だけを順に合わせる

  useEffect(() => () => pauseAudio(), [])

  if (!song) return <SongNotFound />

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

  function runRepeats() {
    if (duration <= 0) return
    const r = autoAlignRepeats(song!, duration)
    if (r.found > 0) apply(r.alignment)
    setRepeatMsg(
      r.found > 0
        ? `繰り返しのセクションを ${r.found} 個、コード進行の一致で合わせました。ずれていたら、下の一覧から直せます。`
        : '合わせられるセクションが見つかりませんでした。先に、Verse・Chorus などの最初の1回を手で合わせてください（同じ名前の見出しで、同じコード進行の場所を探します）。',
    )
  }

  function resetAll() {
    if (manual > 0 && !window.confirm(`手で合わせた ${manual} 行の時間も消して、最初から推定し直します。続けますか？`)) return
    apply(recompute(song!, new Map(), duration))
  }

  function setAt(lineId: string, t: number) {
    apply(setManual(song!, lineId, t, duration))
  }

  function tap() {
    const line = lyricLines[cur]
    if (!line || !hasAudio) return
    setAt(line.id, Math.max(0, getCurrentTime() - delay))
    setCursor(stepCursor(cur, 1))
  }

  // 見出し（[Chorus]など）の直後の行を、「セクションの先頭」とする（歌詞の最初の行も含む）
  const sectionHeads = new Set<string>()
  let afterHeading = true
  for (const l of song.lines) {
    if (l.kind === 'section') afterHeading = true
    else if (l.kind === 'lyric') {
      if (afterHeading) sectionHeads.add(l.id)
      afterHeading = false
    }
  }
  const eligible = (i: number) => !sectionOnly || sectionHeads.has(lyricLines[i].id)
  function stepCursor(from: number, dir: 1 | -1): number {
    let i = from + dir
    while (i >= 0 && i < lyricLines.length && !eligible(i)) i += dir
    if (i < 0) return from
    return Math.min(i, lyricLines.length)
  }
  const cur = cursor < lyricLines.length && !eligible(cursor) ? stepCursor(cursor, 1) : cursor
  const target = lyricLines[cur]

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
                {song.analysis && manual > 0 && (
                  <button className="btn" onClick={runRepeats}>
                    繰り返しのセクションを自動で合わせる
                  </button>
                )}
                {song.alignment && (
                  <button className="btn btn-small" onClick={resetAll}>
                    すべて最初からやり直す
                  </button>
                )}
              </div>
              {repeatMsg && <p className="hint">{repeatMsg}</p>}
              <p className="hint">
                コツ：Verse・Chorus・Bridge など、種類ごとの最初の1回だけを手で合わせてから「繰り返しのセクションを自動で合わせる」を押すと、2回目以降のVerseやChorusの先頭をコード進行から探します。
              </p>
              {!song.analysis && <p className="hint">コード解析をしておくと、コードの変わり目に合わせられるため、少し正確になります。</p>}
            </div>

            <div className="card stack">
              <strong>2. 再生しながら、時間を合わせる（タップ）</strong>
              <p className="hint">
                曲を再生して、歌い出しに合わせてボタンを押すと、その行の時間になります。押した行より前後の行は、自動で割り振り直されます。
                最初の行（歌い出し）と、各セクションの先頭の行（Verse・Chorusなど）だけ合わせると、残りの行は自動でうまく割り振られます。間奏のように歌詞のない部分が途中にあるときは、その直後のセクションを合わせてください。速度を下げる（×0.75など）と押しやすくなります。
              </p>
              {hasAudio ? (
                <>
                  <p className="target-line">
                    次に合わせる行：<strong>{target ? `${cur + 1}行目「${target.text}」` : '（最後まで合わせました）'}</strong>
                  </p>
                  <div className="song-actions">
                    <button className="btn btn-primary tap-btn" onClick={tap} disabled={!target}>
                      ここから歌い出し！
                    </button>
                    <button className="btn btn-small" onClick={() => setCursor(stepCursor(cur, -1))} disabled={stepCursor(cur, -1) === cur}>
                      前に戻る
                    </button>
                    <button className="btn btn-small" onClick={() => setCursor(stepCursor(cur, 1))} disabled={!target}>
                      この行を飛ばす
                    </button>
                  </div>
                  <label className="player-field">
                    <input type="checkbox" checked={sectionOnly} onChange={(e) => setSectionOnly(e.target.checked)} />
                    見出しの先頭の行だけを順に合わせる（おすすめ）
                  </label>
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
                {song.alignment && `\u3000手動 ${manual}行／全${lyricLines.length}行`}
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
