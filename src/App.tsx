import { useEffect, useMemo, useRef, useState } from 'react'
import { computeChroma, estimateChords, estimateKey } from './chordLab/analyze'
import type { ChromaResult } from './chordLab/analyze'
import { decodeToMono } from './chordLab/decode'

interface Timing {
  decodeSec: number
  chromaSec: number
  heapMb: number | null
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return `${m}:${s.toFixed(1).padStart(4, '0')}`
}

function getHeapMb(): number | null {
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
  return mem ? Math.round(mem.usedJSHeapSize / 1024 / 1024) : null
}

const boxStyle: React.CSSProperties = {
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: 12,
  marginBottom: 12,
}
const buttonStyle: React.CSSProperties = {
  minHeight: 48,
  padding: '0 20px',
  fontSize: 16,
  borderRadius: 8,
  border: '1px solid var(--accent-border)',
  background: 'var(--accent-bg)',
  color: 'var(--text-h)',
}

export default function App() {
  const [file, setFile] = useState<File | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [chroma, setChroma] = useState<ChromaResult | null>(null)
  const [timing, setTiming] = useState<Timing | null>(null)
  const [penalty, setPenalty] = useState(1.0)
  const [include7, setInclude7] = useState(true)
  const [currentTime, setCurrentTime] = useState(0)
  const audioRef = useRef<HTMLAudioElement>(null)
  const activeRowRef = useRef<HTMLTableRowElement>(null)

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  const segments = useMemo(
    () => (chroma ? estimateChords(chroma, { penalty, include7 }) : []),
    [chroma, penalty, include7],
  )
  const keys = useMemo(() => (chroma ? estimateKey(chroma) : []), [chroma])
  const activeIndex = segments.findIndex((s) => currentTime >= s.start && currentTime < s.end)

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  function onSelectFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null
    setFile(f)
    setChroma(null)
    setTiming(null)
    setError('')
    setStatus('')
    setCurrentTime(0)
    setAudioUrl(f ? URL.createObjectURL(f) : null)
  }

  async function onAnalyze() {
    if (!file) return
    setBusy(true)
    setError('')
    setChroma(null)
    try {
      setStatus('音声を読み込み中…（画面を開いたままにしてください）')
      const t0 = performance.now()
      const audio = await decodeToMono(file)
      const t1 = performance.now()
      const res = await computeChroma(audio.samples, audio.sampleRate, (r) =>
        setStatus(`解析中… ${Math.round(r * 100)}%（画面を開いたままにしてください）`),
      )
      const t2 = performance.now()
      setChroma(res)
      setTiming({ decodeSec: (t1 - t0) / 1000, chromaSec: (t2 - t1) / 1000, heapMb: getHeapMb() })
      setStatus('解析が完了しました')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(
        `解析に失敗しました：${msg}\n対処：MP3またはWAVファイルか確認し、ページを再読み込みしてもう一度お試しください。それでも失敗する場合は、この文面を教えてください。`,
      )
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  function seekTo(sec: number) {
    if (audioRef.current) audioRef.current.currentTime = sec
  }

  return (
    <div style={{ padding: 16, textAlign: 'left', boxSizing: 'border-box' }}>
      <h1 style={{ fontSize: 24, margin: '8px 0 12px' }}>コード解析 実験ページ</h1>
      <p style={{ marginBottom: 12, fontSize: 14 }}>
        音声ファイルはこの端末の中だけで処理され、保存も送信もされません。
      </p>

      <div style={boxStyle}>
        <input type="file" accept="audio/*,.mp3,.wav" onChange={onSelectFile} disabled={busy} />
        <div style={{ marginTop: 12 }}>
          <button style={buttonStyle} onClick={onAnalyze} disabled={!file || busy}>
            {busy ? '解析中…' : '解析開始'}
          </button>
        </div>
        {status && <p style={{ marginTop: 8 }}>{status}</p>}
        {error && <p style={{ marginTop: 8, color: '#d33', whiteSpace: 'pre-wrap' }}>{error}</p>}
      </div>

      {audioUrl && (
        <div style={boxStyle}>
          <audio
            ref={audioRef}
            src={audioUrl}
            controls
            style={{ width: '100%' }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          />
        </div>
      )}

      {chroma && timing && (
        <>
          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>計測結果</h2>
            <p>曲の長さ：{formatTime(chroma.durationSec)}</p>
            <p>音声の読み込み・変換：{timing.decodeSec.toFixed(1)} 秒</p>
            <p>コード解析の計算：{timing.chromaSec.toFixed(1)} 秒</p>
            <p>
              使用メモリ（目安）：
              {timing.heapMb !== null ? `${timing.heapMb} MB` : 'この端末では取得できません'}
            </p>
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>推定キー（上位3つ）</h2>
            {keys.map((k) => (
              <p key={k.name}>
                {k.name}（一致度 {k.correlation.toFixed(2)}）
              </p>
            ))}
            <p style={{ fontSize: 13, marginTop: 4 }}>
              長調とその平行調（例：G majorとE minor）は、見分けにくい場合があります。
            </p>
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>調整（結果がすぐ変わります）</h2>
            <label style={{ display: 'block', marginBottom: 8 }}>
              コードの切り替わりにくさ：{penalty.toFixed(1)}
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={penalty}
                onChange={(e) => setPenalty(Number(e.target.value))}
                style={{ width: '100%' }}
              />
              <span style={{ fontSize: 13 }}>
                大きいほどコードの数が減り、小さいほど細かく切り替わります。
              </span>
            </label>
            <label style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={include7}
                onChange={(e) => setInclude7(e.target.checked)}
              />{' '}
              7thコード（B7など）を候補に含める
            </label>
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>コード進行（{segments.length}区間）</h2>
            <p style={{ wordBreak: 'break-word' }}>{segments.map((s) => s.label).join(' → ')}</p>
          </div>

          <div style={{ ...boxStyle, maxHeight: '50vh', overflow: 'auto' }}>
            <h2 style={{ fontSize: 18 }}>時間ごとのコード（行をタップすると、その位置から再生）</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {segments.map((s, i) => (
                  <tr
                    key={i}
                    ref={i === activeIndex ? activeRowRef : undefined}
                    onClick={() => seekTo(s.start)}
                    style={{
                      background: i === activeIndex ? 'var(--accent-bg)' : undefined,
                      borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '10px 8px', width: 90 }}>{formatTime(s.start)}</td>
                    <td style={{ padding: '10px 8px', fontWeight: 600 }}>{s.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
