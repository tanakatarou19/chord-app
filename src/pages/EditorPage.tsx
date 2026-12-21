import { useCallback, useEffect, useMemo, useState } from 'react'
import { getCurrentTime, pauseAudio, playAudio, seekTo, useAudioSession } from '../audio/audioSession'
import ChordSheet, { type Selection } from '../components/ChordSheet'
import ChordEditPanel from '../components/ChordEditPanel'
import { addPlacement, deletePlacement, movePlacement, nudgePlacement, renamePlacement } from '../edit/placementEdit'
import { buildPlaySync, currentChordId, currentLineId, lineOfPlacement } from '../edit/playSync'
import { diatonicChords } from '../chords/keyEstimate'
import AudioPicker from '../components/AudioPicker'
import PageHeader from '../components/PageHeader'
import SongNotFound from '../components/SongNotFound'
import PlayerBar from '../components/PlayerBar'
import SaveBadge from '../components/SaveBadge'
import PlacementPanel from '../components/PlacementPanel'
import LyricsEditor from '../components/LyricsEditor'
import ChordModeSwitch from '../components/ChordModeSwitch'
import ChordVoicingCard from '../components/ChordVoicingCard'
import KeyCapoPanel from '../components/KeyCapoPanel'
import ExportPanel from '../components/ExportPanel'
import VersionInfo from '../components/VersionInfo'
import { isDefaultSettings, shapeChord, soundChord, soundKey, type PlaySettings } from '../chords/transpose'
import { NO_CHORD_LABEL, formatChord } from '../chords/chordNames'
import { progressionText, isLowConfidence } from '../chords/segmentsEdit'
import { canRedo, canUndo, getSong, redo, setPlacements, undo, useSongStoreVersion } from '../data/songStore'
import { useChordBasis, useChordDisplayMode } from '../settings/displaySettings'
import { formatClock } from '../utils/time'

export default function EditorPage({ songId }: { songId: string }) {
  useSongStoreVersion()
  const mode = useChordDisplayMode()
  const basis = useChordBasis()
  const audio = useAudioSession()
  const song = getSong(songId)
  const [editing, setEditing] = useState(false)
  const [selection, setSelection] = useState<Selection>(null)
  const [autoScroll, setAutoScroll] = useState(true)
  const [showKeyPanel, setShowKeyPanel] = useState(false)
  const [hideDiagram, setHideDiagram] = useState(false)
  const [focusChord, setFocusChord] = useState<string | null>(null) // 押さえ方を見たいコード（タップ・選択したもの）

  // 別の画面に移るときは、再生を止める
  useEffect(() => () => pauseAudio(), [])

  // キーボード：Ctrl+Z で元に戻す、Ctrl+Y（または Ctrl+Shift+Z）でやり直す（PC）
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo(songId)
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault()
        redo(songId)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [songId])

  // 歌詞の文字をタップしたとき、その文字が、下に出る操作パネルに隠れないようにスクロールする
  const caretKey = selection?.type === 'caret' ? `${selection.lineId}:${selection.offset}` : null
  useEffect(() => {
    if (!caretKey) return
    const el = document.querySelector<HTMLElement>('.ch-caret')
    if (!el) return
    const sheet = document.querySelector<HTMLElement>('.edit-sheet')
    const player = document.querySelector<HTMLElement>('.player')
    const limit = window.innerHeight - (sheet?.offsetHeight ?? 0) - (player?.offsetHeight ?? 0) - 12
    const bottom = el.getBoundingClientRect().bottom
    if (bottom > limit) window.scrollBy({ top: bottom - limit + 24, behavior: 'smooth' })
  }, [caretKey])

  const mine = audio.songId === songId && audio.status === 'ready'
  const sync = useMemo(() => (song ? buildPlaySync(song) : null), [song])
  const nowChord = mine && sync ? currentChordId(sync, audio.currentTime) : null
  // 強調する行は、いまのコードが置かれている行を優先する。コードがなければ、歌詞の時間（推定）から決める
  const nowLine = mine && sync && song ? (lineOfPlacement(song, nowChord) ?? currentLineId(sync, audio.currentTime)) : null

  const candidates = useMemo(() => {
    if (!song) return []
    const count = new Map<string, number>()
    for (const p of song.placements) count.set(p.chord, (count.get(p.chord) ?? 0) + 2)
    for (const seg of song.analysis?.segments ?? []) {
      if (seg.label !== NO_CHORD_LABEL && seg.label !== '?') count.set(seg.label, (count.get(seg.label) ?? 0) + 1)
    }
    const used = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
    const out: string[] = []
    for (const c of [...used.slice(0, 8), ...diatonicChords(song.key)]) if (!out.includes(c)) out.push(c)
    return out.slice(0, 12)
  }, [song])

  // この曲で実際に置かれているコード（出てきた順、重複なし）
  const usedChords = useMemo(() => {
    const out: string[] = []
    if (!song) return out
    for (const p of song.placements) if (p.chord !== NO_CHORD_LABEL && p.chord !== '?' && !out.includes(p.chord)) out.push(p.chord)
    return out
  }, [song])

  // 重み付きの使用コード（おすすめカポの計算用）
  const usedWeighted = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of song?.placements ?? []) if (p.chord !== NO_CHORD_LABEL && p.chord !== '?') m.set(p.chord, (m.get(p.chord) ?? 0) + 1)
    return [...m.entries()].map(([chord, weight]) => ({ chord, weight }))
  }, [song?.placements])

  // 移調・カポの設定。元のコードは変えず、表示のときだけ変換する
  const settings: PlaySettings = { key: song?.key ?? null, transpose: song?.transpose ?? 0, capo: song?.capo ?? 0 }
  const convert = useMemo(() => {
    const st: PlaySettings = { key: song?.key ?? null, transpose: song?.transpose ?? 0, capo: song?.capo ?? 0 }
    if (isDefaultSettings(st)) return undefined
    return basis === 'shape' ? (c: string) => shapeChord(c, st) : (c: string) => soundChord(c, st)
  }, [song?.key, song?.transpose, song?.capo, basis])
  // 編集中は、元のコードのまま見せる（コード名を直すときに、混乱しないように）
  const sheetConvert = editing ? undefined : convert

  const commit = useCallback(
    (change: (cur: NonNullable<ReturnType<typeof getSong>>) => ReturnType<typeof movePlacement>) => {
      const cur = getSong(songId)
      if (!cur) return false
      const next = change(cur)
      if (!next) return false
      setPlacements(songId, next)
      return true
    },
    [songId],
  )

  const onMove = useCallback(
    (id: string, lineId: string, offset: number) => {
      commit((cur) => movePlacement(cur.placements, cur.lines, id, lineId, offset))
    },
    [commit],
  )

  // 見るだけのとき：行・コードをタップすると、その少し前から再生する（時間が分かっているときだけ）
  const playFrom = useCallback((t: number | null) => {
    if (t === null) return
    seekTo(Math.max(0, t - 0.5))
    void playAudio()
  }, [])
  const onTapLine = useCallback(
    (lineId: string) => {
      const cur = getSong(songId)
      const e = cur?.alignment?.entries.find((x) => x.lineId === lineId)
      if (e && getCurrentTime() >= 0) playFrom(e.start)
    },
    [songId, playFrom],
  )
  const onTapChord = useCallback(
    (id: string) => {
      const cur = getSong(songId)
      if (!cur) return
      const t = buildPlaySync(cur).chordTimes.find((c) => c.id === id)?.t
      const chord = cur.placements.find((p) => p.id === id)?.chord
      if (chord) setFocusChord(chord)
      playFrom(t ?? null)
    },
    [songId, playFrom],
  )

  if (!song) return <SongNotFound />

  const selId = selection?.type === 'chord' ? selection.id : null
  const chordOf = (id: string | null) => (id ? (song.placements.find((p) => p.id === id)?.chord ?? null) : null)
  // 図を出すコード：再生中は、いま鳴っているコード／編集中は、選んだコード／それ以外は、最後にタップしたコード
  const shownChord = (mine && audio.playing ? chordOf(nowChord) : null) ?? chordOf(selId) ?? focusChord ?? chordOf(nowChord) ?? usedChords[0] ?? null
  const shownShape = shownChord ? shapeChord(shownChord, settings) : null
  const shownCaption =
    shownChord && !isDefaultSettings(settings)
      ? `元 ${formatChord(shownChord, mode)}／鳴る ${formatChord(soundChord(shownChord, settings), mode)}／押さえる ${formatChord(shapeChord(shownChord, settings), mode)}${settings.capo ? `（カポ${settings.capo}）` : ''}`
      : undefined
  const gridChords = (() => {
    const out: string[] = []
    for (const c of usedChords) {
      const sh = shapeChord(c, settings)
      if (!out.includes(sh)) out.push(sh)
    }
    return out
  })()
  const nextChord = (() => {
    if (!sync || !mine || !audio.playing || !nowChord) return null
    const i = sync.chordTimes.findIndex((c) => c.id === nowChord)
    return i >= 0 && i + 1 < sync.chordTimes.length ? chordOf(sync.chordTimes[i + 1].id) : null
  })()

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
          <button
            className={`btn btn-small${editing ? ' btn-primary' : ''}`}
            aria-pressed={editing}
            onClick={() => {
              setEditing((v) => !v)
              setSelection(null)
            }}
          >
            {editing ? '✔ 編集を終わる' : '✎ コードを編集する'}
          </button>
          <button className="btn btn-small" disabled={!canUndo(song.id)} onClick={() => undo(song.id)} aria-label="元に戻す">
            ↶ 元に戻す
          </button>
          <button className="btn btn-small" disabled={!canRedo(song.id)} onClick={() => redo(song.id)} aria-label="やり直す">
            ↷ やり直す
          </button>
          <button className="btn btn-small" onClick={() => document.getElementById('export-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            ⤓ 書き出し
          </button>
          <label className="player-field" style={{ alignSelf: 'center' }}>
            <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} />
            再生に合わせてスクロール
          </label>
          <button className={`btn btn-small${showKeyPanel ? ' btn-primary' : ''}`} aria-expanded={showKeyPanel} onClick={() => setShowKeyPanel((v) => !v)}>
            キー：{song.key ?? '未設定'}
            {settings.transpose !== 0 && soundKey(settings) ? ` → ${soundKey(settings)}` : ''}
          </button>
          <button className={`btn btn-small${showKeyPanel ? ' btn-primary' : ''}`} aria-expanded={showKeyPanel} onClick={() => setShowKeyPanel((v) => !v)}>
            カポ：{song.capo === 0 ? 'なし' : `${song.capo}フレット`}
          </button>
        </div>

        {showKeyPanel && <KeyCapoPanel song={song} basis={basis} usedChords={usedWeighted} editing={editing} />}

        {shownChord && (
          <div className="card voicing-focus" aria-live="polite">
            <div className="voicing-focus-head">
              <span className="hint">
                {mine && audio.playing ? 'いまのコード' : editing && selId ? '選んだコード' : 'コードの押さえ方'}
                {nextChord ? `\u3000次：${formatChord(sheetConvert ? sheetConvert(nextChord) : nextChord, mode)}` : ''}
              </span>
              <button className="btn btn-small" aria-expanded={!hideDiagram} onClick={() => setHideDiagram((v) => !v)}>
                {hideDiagram ? '図を出す' : '図をたたむ'}
              </button>
            </div>
            {hideDiagram ? (
              <strong className="voicing-name">{formatChord(shownShape ?? shownChord, mode)}</strong>
            ) : (
              <ChordVoicingCard
                compact
                songId={song.id}
                chord={shownShape ?? shownChord}
                displayName={formatChord(shownShape ?? shownChord, mode)}
                saved={song.fingerings?.[shownShape ?? shownChord]}
                size={76}
                caption={shownCaption}
              />
            )}
          </div>
        )}

        <div className="editor-grid">
          <div>
            <ChordSheet
              lines={song.lines}
              placements={song.placements}
              mode={mode}
              convert={sheetConvert}
              editing={editing}
              selection={selection}
              currentLineId={nowLine}
              currentChordId={nowChord}
              playing={mine && audio.playing}
              autoScroll={autoScroll}
              onSelect={setSelection}
              onMove={onMove}
              onTapLine={onTapLine}
              onTapChord={onTapChord}
            />
            {editing && (
              <ChordEditPanel
                lines={song.lines}
                placements={song.placements}
                selection={selection}
                candidates={candidates}
                mode={mode}
                onAdd={(chord) => {
                  if (selection?.type !== 'caret') return
                  const sel = selection
                  let newId: string | null = null
                  commit((cur) => {
                    const r = addPlacement(cur.placements, cur.lines, sel.lineId, sel.offset, chord)
                    newId = r?.id ?? null
                    return r?.placements ?? null
                  })
                  setSelection(newId ? { type: 'chord', id: newId } : selection)
                }}
                onRename={(chord) => selId && commit((cur) => renamePlacement(cur.placements, selId, chord))}
                onDelete={() => {
                  if (!selId) return
                  commit((cur) => deletePlacement(cur.placements, selId))
                  setSelection(null)
                }}
                onNudge={(dir) => selId && commit((cur) => nudgePlacement(cur.placements, cur.lines, selId, dir))}
                onClose={() => setSelection(null)}
              />
            )}
            {!editing && (
              <p className="hint" style={{ marginTop: 8 }}>
                「コードを編集する」を押すと、コードのドラッグ移動・追加・削除ができます。編集しないときは、歌詞の行やコードをタップすると、その位置から再生します（時間が分かっているときだけ）。
              </p>
            )}
          </div>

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
                    {song.analysis.segments.filter(isLowConfidence).length}か所。
                  </p>
                </>
              ) : (
                <div className="placeholder">まだ解析していません。上の「コードを自動解析する」から始められます</div>
              )}
            </div>
            <div id="export-panel">
              <ExportPanel song={song} />
            </div>
            <div className="card">
              <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>この曲で使うコードの押さえ方</h2>
              {usedChords.length === 0 ? (
                <div className="placeholder">コードを置くと、ここに押さえ方が並びます</div>
              ) : (
                <div className="voicing-grid">
                  {gridChords.map((c) => (
                    <ChordVoicingCard key={c} songId={song.id} chord={c} displayName={formatChord(c, mode)} saved={song.fingerings?.[c]} size={100} />
                  ))}
                </div>
              )}
            </div>
            <VersionInfo />
          </aside>
        </div>
      </main>

      <PlayerBar songId={song.id} />
    </>
  )
}
