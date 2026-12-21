import { memo, useEffect, useRef, useState } from 'react'
import { formatChord, type ChordDisplayMode } from '../chords/chordNames'
import { isRecognizedSection } from '../lyrics/sections'
import type { ChordPlacement, LyricLine } from '../data/types'

export type Selection = { type: 'chord'; id: string } | { type: 'caret'; lineId: string; offset: number } | null

interface Props {
  lines: LyricLine[]
  placements: ChordPlacement[]
  mode: ChordDisplayMode
  convert?: (chord: string) => string // 表示のときだけ、コード名を変える（移調・カポ）。元のデータは変えない
  editing: boolean
  selection: Selection
  currentLineId: string | null
  currentChordId: string | null
  playing: boolean
  autoScroll: boolean
  onSelect: (sel: Selection) => void
  onMove: (id: string, lineId: string, offset: number) => void
  onTapLine: (lineId: string) => void // 見るだけのとき：行をタップ
  onTapChord: (id: string) => void // 見るだけのとき：コードをタップ
}

interface Drag {
  id: string
  dx: number
  dy: number
  target: { lineId: string; offset: number } | null
}

// 指やマウスの位置の下にある、行と文字（行の上の余白でも、いちばん近い文字を選ぶ）
function findCell(x: number, y: number): { lineId: string; offset: number } | null {
  const els = document.elementsFromPoint(x, y)
  const lineEl = els.map((e) => e.closest<HTMLElement>('.lyric-line[data-line-id]')).find((e) => e)
  if (!lineEl) return null
  const cells = Array.from(lineEl.querySelectorAll<HTMLElement>('.ch[data-offset]'))
  if (cells.length === 0) return null
  let best = cells[0]
  let bestD = Infinity
  for (const c of cells) {
    const r = c.getBoundingClientRect()
    // 折り返した行でも、指に近い段の文字を選ぶ
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0
    const dy = y < r.top - 30 ? r.top - 30 - y : y > r.bottom ? y - r.bottom : 0
    const d = dx + dy * 3
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return { lineId: lineEl.dataset.lineId!, offset: Number(best.dataset.offset) }
}

function ChordSheetInner(props: Props) {
  const { lines, placements, mode, editing, selection, currentLineId, currentChordId, playing, autoScroll } = props
  const { onSelect, onMove, onTapLine, onTapChord } = props
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null)
  const rootRef = useRef<HTMLElement>(null)

  // 再生中、いまの行が見えるように、自動でスクロールする
  useEffect(() => {
    if (!autoScroll || !playing || !currentLineId) return
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-line-id="${CSS.escape(currentLineId)}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [currentLineId, autoScroll, playing])

  const byLine = new Map<string, ChordPlacement[]>()
  for (const p of placements) byLine.set(p.lineId, [...(byLine.get(p.lineId) ?? []), p])
  const hasLyrics = lines.some((l) => l.kind === 'lyric')
  const selChordId = selection?.type === 'chord' ? selection.id : null

  function chordHandlers(p: ChordPlacement) {
    if (!editing) return {}
    return {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = { id: p.id, x: e.clientX, y: e.clientY, moved: false }
        onSelect({ type: 'chord', id: p.id })
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        const d = dragRef.current
        if (!d || d.id !== p.id) return
        const dx = e.clientX - d.x
        const dy = e.clientY - d.y
        if (!d.moved && Math.hypot(dx, dy) < 8) return // 少し動いたら「移動」。それまでは「選ぶ」だけ
        d.moved = true
        setDrag({ id: p.id, dx, dy, target: findCell(e.clientX, e.clientY) })
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
        const d = dragRef.current
        dragRef.current = null
        if (!d || d.id !== p.id) return
        if (d.moved) {
          const t = findCell(e.clientX, e.clientY)
          setDrag(null)
          if (t) onMove(p.id, t.lineId, t.offset)
        }
      },
      onPointerCancel: () => {
        dragRef.current = null
        setDrag(null)
      },
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
    }
  }

  return (
    <section className={`card lyrics${editing ? ' lyrics-editing' : ''}`} aria-label="歌詞とコード" ref={rootRef}>
      {!hasLyrics && <p className="hint">歌詞がありません。</p>}
      {lines.map((line) => {
        if (line.kind === 'blank') return <div className="blank-line" key={line.id} />
        if (line.kind === 'section') {
          return (
            <div key={line.id} className="section-row">
              <span className="section-label">{line.text}</span>
              {!isRecognizedSection(line.text) && (
                <span className="badge badge-warn" style={{ marginLeft: 6 }}>
                  未認識
                </span>
              )}
            </div>
          )
        }
        const chars = Array.from(line.text)
        const mine = byLine.get(line.id) ?? []
        const byOffset = new Map<number, ChordPlacement[]>()
        for (const p of mine) byOffset.set(p.offset, [...(byOffset.get(p.offset) ?? []), p])
        const maxOffset = mine.reduce((m, p) => Math.max(m, p.offset), -1)
        const count = Math.max(chars.length, maxOffset + 1)
        const caret = selection?.type === 'caret' && selection.lineId === line.id ? selection.offset : -1
        return (
          <div
            className={`lyric-line${line.id === currentLineId ? ' lyric-line-now' : ''}`}
            data-line-id={line.id}
            key={line.id}
            onClick={editing ? undefined : () => onTapLine(line.id)}
          >
            {Array.from({ length: count }, (_, i) => {
              const target = drag?.target?.lineId === line.id && drag.target.offset === i
              return (
                <span
                  className={`ch${i === caret ? ' ch-caret' : ''}${target ? ' ch-target' : ''}`}
                  key={i}
                  data-offset={i}
                  onClick={editing ? () => onSelect({ type: 'caret', lineId: line.id, offset: i }) : undefined}
                >
                  {byOffset.get(i)?.map((p) => {
                    const dragging = drag?.id === p.id
                    return (
                      <span
                        key={p.id}
                        className={`chord${p.uncertain ? ' chord-low' : ''}${editing ? ' chord-edit' : ''}${p.id === selChordId ? ' chord-selected' : ''}${p.id === currentChordId ? ' chord-now' : ''}${dragging ? ' chord-dragging' : ''}`}
                        style={dragging ? { transform: `translate(${drag.dx}px, ${drag.dy - 28}px)` } : undefined}
                        title={p.uncertain ? '解析の確からしさが低いコード（要確認）' : undefined}
                        onClick={editing ? undefined : (e) => {
                          e.stopPropagation()
                          onTapChord(p.id)
                        }}
                        {...chordHandlers(p)}
                      >
                        {formatChord(props.convert ? props.convert(p.chord) : p.chord, mode)}
                      </span>
                    )
                  })}
                  {chars[i] ?? '\u3000'}
                </span>
              )
            })}
          </div>
        )
      })}
    </section>
  )
}

const ChordSheet = memo(ChordSheetInner)
export default ChordSheet
