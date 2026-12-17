import { getLoadedAudioFile, loadAudio, pauseAudio, useAudioSession } from '../audio/audioSession'
import { startAnalysis, useAnalysisJob, JOB_STEPS } from '../analysis/analysisJob'
import ChordModeSwitch from '../components/ChordModeSwitch'
import PageHeader from '../components/PageHeader'
import PlayerBar from '../components/PlayerBar'
import SegmentRow from '../components/SegmentRow'
import { formatChord } from '../chords/chordNames'
import { ALL_KEY_NAMES } from '../chords/keyEstimate'
import { changeSegmentChord, deleteSegment, isLowConfidence, progressionText } from '../chords/segmentsEdit'
import { getSong, updateAnalysis, useSongStoreVersion } from '../data/songStore'
import { useChordDisplayMode } from '../settings/displaySettings'
import { useEffect } from 'react'
import { formatClock } from '../utils/time'

function ProgressList({ songId }: { songId: string }) {
  const job = useAnalysisJob()
  if (job.songId !== songId || !job.running) return null
  return (
    <div className="card stack" aria-live="polite">
      <strong>解析中です（画面を開いたままにしてください）</strong>
      <ol className="steps">
        {JOB_STEPS.map(({ step, text }) => {
          const done = job.doneSteps.includes(step)
          const active = job.step === step
          return (
            <li key={step} className={done ? 'step-done' : active ? 'step-active' : 'step-wait'}>
              <span>
                {done ? '✔ ' : active ? '▶ ' : '・'}
                {text}
                {active && step !== 'prepare' && step !== 'decode' ? `　${Math.round(job.ratio * 100)}%` : ''}
              </span>
              {active && (
                <progress
                  value={step === 'decode' || step === 'prepare' ? undefined : job.ratio}
                  max={1}
                  aria-label={text}
                />
              )}
            </li>
          )
        })}
      </ol>
      <p className="hint">{job.message}　途中で、画面が数秒止まることがあります。</p>
    </div>
  )
}

export default function AnalysisPage({ songId }: { songId: string }) {
  useSongStoreVersion()
  const audio = useAudioSession()
  const job = useAnalysisJob()
  const mode = useChordDisplayMode()
  const song = getSong(songId)

  // 別の画面に移るときは、再生を止める（解析は続けられる）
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

  const file = getLoadedAudioFile(songId)
  const running = job.running
  const analysis = song.analysis
  const hasAudio = audio.songId === songId && audio.status === 'ready'

  function onSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) loadAudio(songId, f)
    e.target.value = ''
  }

  const fileProblem = audio.songId === songId && audio.status === 'error' ? audio.errorMessage : null

  return (
    <>
      <PageHeader title="コード解析" backHref={`#/song/${encodeURIComponent(songId)}`} />
      <main className="page-body stack">
        <h2 style={{ fontSize: '1.05rem' }}>{song.title}</h2>

        <div className="card stack">
          <div>
            <strong>音声ファイル：</strong>
            {hasAudio ? (
              <span>
                {audio.fileName}（{formatClock(audio.duration)}）
              </span>
            ) : audio.songId === songId && audio.status === 'loading' ? (
              <span className="hint">読み込み中…</span>
            ) : (
              <span className="hint">未選択</span>
            )}
          </div>
          {fileProblem && <p className="error-text">{fileProblem}</p>}
          <div className="song-actions">
            <label className={`btn btn-small${running ? ' btn-disabled' : ''}`}>
              {hasAudio ? '別のファイルを選ぶ' : '音声ファイルを選ぶ（MP3 / WAV）'}
              <input
                type="file"
                accept=".mp3,.wav,audio/mpeg,audio/wav"
                onChange={onSelect}
                disabled={running}
                style={{ display: 'none' }}
              />
            </label>
            <button
              className="btn btn-primary"
              disabled={!file || running}
              onClick={() => file && void startAnalysis(songId, file)}
            >
              {analysis ? 'もう一度解析する' : '解析を始める'}
            </button>
          </div>
          <p className="hint">
            音声は、この端末の中だけで解析されます（外部には送られず、保存もされません）。長い曲では数十秒〜1分ほどかかることがあります。
            初回は、AIのファイル（約32MB）を読み込むため、少し時間がかかります。
          </p>
          {analysis && (
            <p className="hint">もう一度解析すると、手で直した内容は、新しい結果で置き換わります。</p>
          )}
        </div>

        <ProgressList songId={songId} />
        {job.songId === songId && job.error && <p className="error-text">{job.error}</p>}

        {analysis && (
          <>
            <div className="card stack">
              <ChordModeSwitch />
              <div>
                <strong>キー（調）</strong>
                <p className="hint">点数の高い順の候補です。違うと思ったら、選び直してください。</p>
                <div className="song-actions" style={{ marginTop: 8 }}>
                  {analysis.keyCandidates.map((c) => (
                    <button
                      key={c.name}
                      className={`btn btn-small${analysis.key === c.name ? ' btn-primary' : ''}`}
                      aria-pressed={analysis.key === c.name}
                      onClick={() => updateAnalysis(songId, (a) => ({ ...a, key: c.name }))}
                    >
                      {c.name}（{c.score.toFixed(1)}）
                    </button>
                  ))}
                  <label className="player-field">
                    ほかのキー
                    <select
                      value={analysis.key ?? ''}
                      onChange={(e) => updateAnalysis(songId, (a) => ({ ...a, key: e.target.value || null }))}
                    >
                      <option value="">（未設定）</option>
                      {ALL_KEY_NAMES.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              <p className="hint">G と Em のように、見分けがつきにくいキーがあります（同じ音を使う「兄弟」のキーです）。</p>
            </div>

            <div className="card stack">
              <strong>コード進行（N.C. を除く）</strong>
              <p className="prog">{progressionText(analysis.segments, (l) => formatChord(l, mode)) || '（コードが見つかりませんでした）'}</p>
              <p className="hint">
                下の一覧で、時間のボタンを押すと、その位置から再生します。コード名を押すと、修正・削除ができます。
                「要確認」は、AIの確からしさが低い区間です（{analysis.segments.filter(isLowConfidence).length}か所）。
              </p>
            </div>

            <ul className="seg-list">
              {analysis.segments.map((seg) => (
                <SegmentRow
                  key={seg.id}
                  seg={seg}
                  mode={mode}
                  canPlay={hasAudio}
                  onChange={(label) =>
                    updateAnalysis(songId, (a) => ({ ...a, segments: changeSegmentChord(a.segments, seg.id, label) }))
                  }
                  onDelete={() =>
                    updateAnalysis(songId, (a) => ({ ...a, segments: deleteSegment(a.segments, seg.id) }))
                  }
                />
              ))}
            </ul>

            <div className="card">
              <p className="hint">
                所要時間：音声の読み込み {analysis.timing.decodeSec.toFixed(1)}秒 ／ AIの準備 {analysis.timing.loadSec.toFixed(1)}秒 ／
                音の分析 {analysis.timing.cqtSec.toFixed(1)}秒 ／ AI推定 {analysis.timing.modelSec.toFixed(1)}秒
                {analysis.timing.heapMb !== null && ` ／ メモリ使用量 約${analysis.timing.heapMb}MB`}
              </p>
            </div>

            <a className="btn btn-primary" href={`#/song/${encodeURIComponent(songId)}`}>
              編集画面へ（解析結果を確認）
            </a>
          </>
        )}
      </main>
      <PlayerBar songId={songId} />
    </>
  )
}
