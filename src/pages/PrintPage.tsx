// 印刷・PDF用の画面。ブラウザの印刷機能で「PDFとして保存」する（アプリの外には何も送りません）
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import ChordDiagram from '../components/ChordDiagram'
import ChordSheet from '../components/ChordSheet'
import SongNotFound from '../components/SongNotFound'
import { NO_CHORD_LABEL, formatChord } from '../chords/chordNames'
import { pickVoicing, voicingsFor } from '../chords/fingerings'
import { isDefaultSettings, shapeChord, soundChord, soundKey, type PlaySettings } from '../chords/transpose'
import { getSong, useSongStoreVersion } from '../data/songStore'
import { safeFileName } from '../export/jsonExport'
import type { ExportBasis } from '../export/textExport'
import { useChordBasis, useChordDisplayMode } from '../settings/displaySettings'

const noop = () => {}

// A4（余白14mm）の中身は 182mm × 269mm。1mm＝約3.78px。ほんの少し余裕を見る
const PAGE_W_PX = 794 // 紙の幅（210mm）
const PAGE_H_PX = 1000
const FIT_FONTS = [1.5, 1.4, 1.3, 1.2, 1.1, 1.0, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6]
const SIZE_REM: Record<'small' | 'medium' | 'large', number> = { small: 0.95, medium: 1.15, large: 1.4 }
interface Fit {
  font: number
  cols: number
  fits: boolean
  wrapped: boolean // 長い行が折り返されている
}
type Size = 'small' | 'medium' | 'large'
const BASIS_TEXT: Record<ExportBasis, string> = { shape: '押さえる形（カポ基準）', sound: '鳴るコード', original: '元のコード' }

export default function PrintPage({ songId }: { songId: string }) {
  useSongStoreVersion()
  const song = getSong(songId)
  const mode = useChordDisplayMode()
  const sheetBasis = useChordBasis()
  const [basis, setBasis] = useState<ExportBasis | null>(null)
  const [size, setSize] = useState<Size>('medium')
  const [twoCol, setTwoCol] = useState(false)
  const [withDiagrams, setWithDiagrams] = useState(true)
  const [fitOne, setFitOne] = useState(true) // A4 1枚に収める（自動）
  const [fit, setFit] = useState<Fit | null>(null)
  const [scale, setScale] = useState(1)
  const paperRef = useRef<HTMLDivElement>(null)
  const colsRef = useRef<HTMLDivElement>(null)
  const [paperH, setPaperH] = useState<number | null>(null)
  const chosen: ExportBasis = basis ?? sheetBasis

  // PDFの初期のファイル名は、ページの題名が使われる
  const title = song?.title
  useEffect(() => {
    if (!title) return
    const prev = document.title
    document.title = safeFileName(title)
    return () => {
      document.title = prev
    }
  }, [title])

  const st: PlaySettings = { key: song?.key ?? null, transpose: song?.transpose ?? 0, capo: song?.capo ?? 0 }
  const convert = useMemo(() => {
    if (chosen === 'original') return undefined
    const s: PlaySettings = { key: song?.key ?? null, transpose: song?.transpose ?? 0, capo: song?.capo ?? 0 }
    return chosen === 'shape' ? (c: string) => shapeChord(c, s) : (c: string) => soundChord(c, s)
  }, [chosen, song?.key, song?.transpose, song?.capo])

  // 画面が狭いときは、紙の見た目を縮めて見せる（印刷には影響しない）
  useEffect(() => {
    const on = () => setScale(Math.min(1, (window.innerWidth - 16) / PAGE_W_PX))
    on()
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  // 1枚に収める：文字の大きさと段の数を、大きい方から順に試して、収まる最初の組み合わせを選ぶ
  const contentKey = song ? `${song.lines.length}:${song.placements.length}:${song.updatedAt}` : ''
  useLayoutEffect(() => {
    const paper = paperRef.current
    const cols = colsRef.current
    if (!fitOne || !paper || !cols) return
    let cancelled = false
    const run = () => {
      if (cancelled) return
      let chosen: Fit | null = null
      // 1回目：行が折り返されない組み合わせ。2回目：折り返しを許す組み合わせ
      for (const allowWrap of [false, true]) {
        outer: for (const font of FIT_FONTS) {
          for (const c of [1, 2, 3]) {
            paper.style.setProperty('--print-font', `${font}rem`)
            cols.style.columnCount = String(c)
            const lines = Array.from(paper.querySelectorAll<HTMLElement>('.lyric-line'))
            const hs = lines.map((l) => l.getBoundingClientRect().height)
            const minH = hs.length ? Math.min(...hs) : 0
            const wrapped = hs.some((h) => h > minH * 1.5)
            if (wrapped && !allowWrap) continue
            if ((paper.querySelector<HTMLElement>('.print-sheet')?.offsetHeight ?? 0) <= PAGE_H_PX) {
              chosen = { font, cols: c, fits: true, wrapped }
              break outer
            }
          }
        }
        if (chosen) break
      }
      if (!chosen) {
        // どれも収まらないときは、いちばん小さい文字で、高さがいちばん低くなる段の数にする
        const font = FIT_FONTS[FIT_FONTS.length - 1]
        paper.style.setProperty('--print-font', `${font}rem`)
        let best = 1
        let bestH = Infinity
        for (const c of [1, 2, 3]) {
          cols.style.columnCount = String(c)
          const h = paper.querySelector<HTMLElement>('.print-sheet')?.offsetHeight ?? Infinity
          if (h < bestH) {
            best = c
            bestH = h
          }
        }
        cols.style.columnCount = String(best)
        chosen = { font, cols: best, fits: false, wrapped: true }
      }
      setFit(chosen)
    }
    run()
    void document.fonts?.ready.then(run)
    return () => {
      cancelled = true
    }
  }, [fitOne, withDiagrams, chosen, contentKey, song?.key, song?.capo, song?.transpose, mode])

  // 紙の見た目の高さ（縮めて表示するとき、下の余白が余らないように）
  useLayoutEffect(() => {
    if (paperRef.current) setPaperH(paperRef.current.offsetHeight)
  }, [fit, fitOne, size, twoCol, withDiagrams, chosen, contentKey, mode])

  if (!song) return <SongNotFound />

  // 使うコードの押さえ方（図は、押さえる形で出す）
  const shapes: string[] = []
  for (const p of song.placements) {
    if (p.chord === NO_CHORD_LABEL || p.chord === '?') continue
    const sh = shapeChord(p.chord, st)
    if (!shapes.includes(sh)) shapes.push(sh)
  }

  const meta = [
    song.key ? `キー：${song.key}${st.transpose !== 0 ? ` → ${soundKey(st) ?? ''}（${st.transpose > 0 ? '+' : ''}${st.transpose}半音）` : ''}` : null,
    `カポ：${st.capo === 0 ? 'なし' : `${st.capo}フレット`}`,
    isDefaultSettings(st) ? null : `コード表記：${BASIS_TEXT[chosen]}`,
  ].filter(Boolean)

  return (
    <div className="print-page">
      <div className="no-print print-bar stack">
        <div className="toolbar">
          <a className="btn btn-small" href={`#/song/${encodeURIComponent(song.id)}`}>
            ← 編集に戻る
          </a>
          <button className="btn btn-small btn-primary" onClick={() => window.print()}>
            🖨 印刷 / PDFとして保存
          </button>
        </div>
        <div className="print-options">
          <label>
            コード：
            <select value={chosen} onChange={(e) => setBasis(e.target.value as ExportBasis)}>
              <option value="shape">押さえる形（カポ基準）</option>
              <option value="sound">鳴るコード</option>
              <option value="original">元のコード</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={fitOne} onChange={(e) => setFitOne(e.target.checked)} /> A4 1枚に収める（自動）
          </label>
          <label>
            文字の大きさ：
            <select value={size} disabled={fitOne} onChange={(e) => setSize(e.target.value as Size)}>
              <option value="small">小</option>
              <option value="medium">中</option>
              <option value="large">大</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={twoCol} disabled={fitOne} onChange={(e) => setTwoCol(e.target.checked)} /> 2段組み
          </label>
          <label>
            <input type="checkbox" checked={withDiagrams} onChange={(e) => setWithDiagrams(e.target.checked)} /> 押さえ方の図を付ける
          </label>
        </div>
        {fitOne && fit && (
          <p className={fit.fits ? 'hint' : 'notice'}>
            {fit.fits
              ? `A4 1枚に収まるように、文字の大きさと段の数を自動で選びました（${fit.cols}段・文字 ${Math.round((fit.font / 1.15) * 100)}%）。${fit.wrapped ? ' 長い行は折り返されます。' : ''}`
              : 'いちばん小さい文字にしても、A4 1枚には収まりません。2ページ以上になります。「押さえ方の図を付ける」を外すと、収まることがあります。'}
          </p>
        )}
        <p className="hint">
          「印刷 / PDFとして保存」を押すと、印刷の画面が開きます。<strong>プリンター（送信先）を「PDFに保存」</strong>にして、保存してください。下の白い部分が、そのままPDFになります。
        </p>
      </div>

      <div className="print-stage">
      <div className="print-scaled" style={{ width: PAGE_W_PX * scale, height: paperH ? paperH * scale : undefined }}>
      <div className="print-paper" ref={paperRef} style={{ transform: `scale(${scale})`, ['--print-font' as string]: `${fitOne ? (fit?.font ?? 1.0) : SIZE_REM[size]}rem` }}>
      <article className="print-sheet">
        <h1>{song.title}</h1>
        {meta.length > 0 && <p className="print-meta">{meta.join('　／　')}</p>}
        {withDiagrams && shapes.length > 0 && (
          <div className="print-diagrams">
            {shapes.map((c) => {
              const v = pickVoicing(voicingsFor(c), song.fingerings?.[c]).voicing
              return v ? (
                <div className="print-diagram" key={c}>
                  <strong>{formatChord(c, mode)}</strong>
                  <ChordDiagram voicing={v} name={formatChord(c, mode)} size={fitOne && fit && fit.font < 0.9 ? 44 : 58} />
                </div>
              ) : null
            })}
          </div>
        )}
        <div ref={colsRef} className="print-cols" style={{ columnCount: fitOne ? (fit?.cols ?? 1) : twoCol ? 2 : 1 }}>
          <ChordSheet
            lines={song.lines}
            placements={song.placements}
            mode={mode}
            convert={convert}
            editing={false}
            selection={null}
            currentLineId={null}
            currentChordId={null}
            playing={false}
            autoScroll={false}
            onSelect={noop}
            onMove={noop}
            onTapLine={noop}
            onTapChord={noop}
          />
        </div>
      </article>
      </div>
      </div>
      </div>
    </div>
  )
}
