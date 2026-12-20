import { useEffect } from 'react'
import { pauseAudio } from '../audio/audioSession'
import AudioPicker from '../components/AudioPicker'
import PageHeader from '../components/PageHeader'
import PlayerBar from '../components/PlayerBar'
import SaveBadge from '../components/SaveBadge'
import PlacementPanel from '../components/PlacementPanel'
import LyricsEditor from '../components/LyricsEditor'
import { isRecognizedSection } from '../lyrics/sections'
import ChordModeSwitch from '../components/ChordModeSwitch'
import { formatChord, type ChordDisplayMode } from '../chords/chordNames'
import { progressionText, isLowConfidence } from '../chords/segmentsEdit'
import { getSong, useSongStoreVersion } from '../data/songStore'
import { useChordDisplayMode } from '../settings/displaySettings'
import { formatClock } from '../utils/time'
import type { ChordPlacement, LyricLine } from '../data/types'

// 歌詞の1行。コードは「その行の何文字目か」を基準に、文字のすぐ上へ置く（画面の座標では持たない）
function LyricRow({ line, placements, mode }: { line: LyricLine; placements: ChordPlacement[]; mode: ChordDisplayMode }) {
  const chars = Array.from(line.text)
  const byOffset = new Map<number, ChordPlacement[]>()
  for (const p of placements) byOffset.set(p.offset, [...(byOffset.get(p.offset) ?? []), p])
  const maxOffset = placements.reduce((m, p) => Math.max(m, p.offset), -1)
  const count = Math.max(chars.length, maxOffset + 1)
  const cells = Array.from({ length: count }, (_, i) => chars[i] ?? '\u3000')
  return (
    <div className="lyric-line">
      {cells.map((ch, i) => (
        <span className="ch" key={i}>
          {byOffset.get(i)?.map((p, k) => (
            <span className={`chord${p.uncertain ? ' chord-low' : ''}`} key={k} title={p.uncertain ? '解析の確からしさが低いコード（要確認）' : undefined}>
              {formatChord(p.chord, mode)}
            </span>
          ))}
          {ch}
        </span>
      ))}
    </div>
  )
}

export default function EditorPage({ songId }: { songId: string }) {
  useSongStoreVersion()
  const mode = useChordDisplayMode()
  const song = getSong(songId)

  // 別の画面に移るときは、再生を止める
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

  const byLine = new Map<string, ChordPlacement[]>()
  for (const p of song.placements) byLine.set(p.lineId, [...(byLine.get(p.lineId) ?? []), p])
  const hasLyrics = song.lines.some((l) => l.kind === 'lyric')

  return (
    <>
      <PageHeader title={song.title} backHref="#/" right={<SaveBadge state={song.saveState} />} />
      <main className="page-body">
        <AudioPicker songId={song.id} savedFileName={song.audioFileName} />

        <div className="toolbar" style={{ marginBottom: 8 }}>
          <a className="btn btn-small btn-primary" href={`#/analyze/${encodeURIComponent(song.id)}`}>
            {song.analysis ? 'コード解析の結果を見る／やり直す' : 'コードを自動解析する'}
          </a>
          <a className="btn btn-small btn-primary" href={`#/align/${encodeURIComponent(song.id)}`}>
            {song.alignment ? '歌詞の時間合わせを見る／直す' : '歌詞の時間を合わせる'}
          </a>
          <ChordModeSwitch />
        </div>

        <div className="toolbar">
          <button className="btn btn-small" disabled title="STEP 7で対応">
            ↶ 元に戻す
          </button>
          <button className="btn btn-small" disabled title="STEP 7で対応">
            ↷ やり直す
          </button>
          <button className="btn btn-small" disabled title="STEP 8で対応">
            キー：{song.key ?? '未設定'}
          </button>
          <button className="btn btn-small" disabled title="STEP 8で対応">
            カポ：{song.capo === 0 ? 'なし' : `${song.capo}フレット`}
          </button>
        </div>

        <div className="editor-grid">
          <section className="card lyrics" aria-label="歌詞とコード">
            {hasLyrics ? (
              song.lines.map((line) => {
                if (line.kind === 'blank') return <div className="blank-line" key={line.id} />
                if (line.kind === 'section') {
                  return (
                    <div key={line.id}>
                      <span className="section-label">{line.text}</span>
                      {!isRecognizedSection(line.text) && <span className="badge badge-warn" style={{ marginLeft: 6 }}>未認識</span>}
                    </div>
                  )
                }
                return <LyricRow key={line.id} line={line} placements={byLine.get(line.id) ?? []} mode={mode} />
              })
            ) : (
              <p className="hint">歌詞がありません。</p>
            )}
          </section>

          <aside className="side-panel stack">
            <PlacementPanel songId={song.id} />
            <details className="card">
              <summary>歌詞・見出しを編集する</summary>
              <div style={{ marginTop: 10 }}>
                <LyricsEditor songId={song.id} />
              </div>
            </details>
            <div className="card">
              <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>解析されたコード進行</h2>
              {song.analysis ? (
                <>
                  <p className="prog">{progressionText(song.analysis.segments, (l) => formatChord(l, mode)) || '（なし）'}</p>
                  <p className="hint" style={{ marginTop: 6 }}>
                    {formatClock(song.analysis.durationSec)}の曲／{song.analysis.segments.length}区間／要確認{' '}
                    {song.analysis.segments.filter(isLowConfidence).length}か所。歌詞への割り当ては、STEP 5で対応します。
                  </p>
                </>
              ) : (
                <div className="placeholder">まだ解析していません。上の「コードを自動解析する」から始められます</div>
              )}
            </div>
            <div className="card">
              <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>コードダイアグラム</h2>
              <div className="placeholder">コードの押さえ方の表示は、STEP 8で対応します</div>
            </div>
            <div className="card">
              <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>タイムライン</h2>
              <div className="placeholder">補助タイムラインは、STEP 7で対応します</div>
            </div>
          </aside>
        </div>
      </main>

      <PlayerBar songId={song.id} />
    </>
  )
}
