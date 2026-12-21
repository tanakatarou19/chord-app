import { useEffect, useMemo, useRef, useState } from 'react'
import {
  NOTE_NAMES,
  averageChroma,
  chromaAt,
  computeChroma,
  estimateChords,
  estimateKey,
  estimateTuning,
} from '../chordLab/analyze'
import type { ChromaResult, TuningResult } from '../chordLab/analyze'
import { decodeToMono } from '../chordLab/decode'
import { runAiChords } from '../chordLab/aiRunner'
import type { AiResult } from '../chordLab/aiRunner'
import type { ChordSegment } from '../chordLab/analyze'

interface Analysis {
  raw: ChromaResult // 音程のずれを補正しない結果
  tuned: ChromaResult // 音程のずれを補正した結果
  tuning: TuningResult
  durationSec: number
}

interface Timing {
  decodeSec: number
  analyzeSec: number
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
const numberStyle: React.CSSProperties = { width: 80, minHeight: 40, fontSize: 16, margin: '0 6px' }

// 12音の強さを棒グラフで表示する
function ChromaBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1e-6)
  const top = new Set(
    values
      .map((v, i) => [v, i] as const)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 4)
      .map(([, i]) => i),
  )
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 110 }}>
      {values.map((v, i) => (
        <div key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
          <div
            style={{
              height: Math.max(2, (v / max) * 80),
              background: top.has(i) ? 'var(--accent)' : 'var(--border)',
              borderRadius: 2,
            }}
          />
          <div style={{ marginTop: 2, fontWeight: top.has(i) ? 700 : 400 }}>{NOTE_NAMES[i]}</div>
        </div>
      ))}
    </div>
  )
}

export default function LabPage() {
  const [file, setFile] = useState<File | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [timing, setTiming] = useState<Timing | null>(null)
  const [useTuned, setUseTuned] = useState(true)
  const [penalty, setPenalty] = useState(1.0)
  const [include7, setInclude7] = useState(true)
  const [rangeStart, setRangeStart] = useState(60)
  const [rangeEnd, setRangeEnd] = useState(80)
  const [currentTime, setCurrentTime] = useState(0)
  const [engine, setEngine] = useState<'simple' | 'ai'>('simple')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiStatus, setAiStatus] = useState('')
  const [aiError, setAiError] = useState('')
  const [aiResult, setAiResult] = useState<AiResult | null>(null)
  const samplesRef = useRef<Float32Array | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const activeRowRef = useRef<HTMLTableRowElement>(null)

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  const chroma = analysis ? (useTuned ? analysis.tuned : analysis.raw) : null
  const simpleSegments = useMemo(
    () => (chroma ? estimateChords(chroma, { penalty, include7 }) : []),
    [chroma, penalty, include7],
  )
  const segments: ChordSegment[] = engine === 'ai' && aiResult ? aiResult.segments : simpleSegments
  const keys = useMemo(() => (chroma ? estimateKey(chroma) : []), [chroma])
  const rangeAvg = useMemo(
    () => (chroma ? averageChroma(chroma, rangeStart, rangeEnd) : []),
    [chroma, rangeStart, rangeEnd],
  )
  const rangeSegments = segments.filter((s) => s.end > rangeStart && s.start < rangeEnd)
  const nowChroma = chroma ? chromaAt(chroma, currentTime) : []
  const activeIndex = segments.findIndex((s) => currentTime >= s.start && currentTime < s.end)

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  function onSelectFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null
    setFile(f)
    setAnalysis(null)
    setTiming(null)
    setError('')
    setStatus('')
    setCurrentTime(0)
    setEngine('simple')
    setAiResult(null)
    setAiError('')
    setAiStatus('')
    samplesRef.current = null
    setAudioUrl(f ? URL.createObjectURL(f) : null)
  }

  async function onAnalyze() {
    if (!file) return
    setBusy(true)
    setError('')
    setAnalysis(null)
    try {
      setStatus('音声を読み込み中…（画面を開いたままにしてください）')
      const t0 = performance.now()
      const audio = await decodeToMono(file)
      samplesRef.current = audio.samples
      const t1 = performance.now()
      setStatus('音程のずれを調べています…')
      const tuning = await estimateTuning(audio.samples, audio.sampleRate)
      const raw = await computeChroma(audio.samples, audio.sampleRate, 0, (r) =>
        setStatus(`解析中（1/2）… ${Math.round(r * 100)}%（画面を開いたままにしてください）`),
      )
      const tuned = await computeChroma(
        audio.samples,
        audio.sampleRate,
        tuning.offsetSemitones,
        (r) => setStatus(`解析中（2/2）… ${Math.round(r * 100)}%（画面を開いたままにしてください）`),
      )
      const t2 = performance.now()
      setAnalysis({ raw, tuned, tuning, durationSec: audio.durationSec })
      setTiming({ decodeSec: (t1 - t0) / 1000, analyzeSec: (t2 - t1) / 1000, heapMb: getHeapMb() })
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

  async function onAiAnalyze() {
    if (!samplesRef.current) return
    setAiBusy(true)
    setAiError('')
    try {
      const result = await runAiChords(samplesRef.current, setAiStatus)
      setAiResult(result)
      setEngine('ai')
      setAiStatus('AIでの解析が完了しました')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setAiError(`AIでの解析に失敗しました：${msg}\n対処：この文面を、そのまま教えてください。`)
      setAiStatus('')
    } finally {
      setAiBusy(false)
    }
  }

  function seekTo(sec: number) {
    if (audioRef.current) audioRef.current.currentTime = sec
  }

  const cents = analysis ? Math.round(analysis.tuning.offsetSemitones * 100) : 0

  return (
    <div style={{ padding: 16, textAlign: 'left', boxSizing: 'border-box' }}>
      <p style={{ marginBottom: 8 }}>
        <a href="#/">← 曲一覧へ戻る</a>
      </p>
      <h1 style={{ fontSize: 24, margin: '8px 0 12px' }}>コード解析 実験ページ（開発用）</h1>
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

      {analysis && chroma && timing && (
        <>
          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>計測結果</h2>
            <p>曲の長さ：{formatTime(analysis.durationSec)}</p>
            <p>音声の読み込み・変換：{timing.decodeSec.toFixed(1)} 秒</p>
            <p>解析の計算（音程のずれの推定を含む）：{timing.analyzeSec.toFixed(1)} 秒</p>
            <p>
              使用メモリ（目安）：
              {timing.heapMb !== null ? `${timing.heapMb} MB` : 'この端末では取得できません'}
            </p>
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>音程のずれ（診断）</h2>
            <p>
              推定：{cents >= 0 ? '+' : ''}
              {cents} セント（確からしさ {analysis.tuning.strength.toFixed(2)}）
            </p>
            <p style={{ fontSize: 13, margin: '4px 0 8px' }}>
              100セントが半音です。標準（A=440Hz）からずれていると、コードを取り違えやすくなります。
            </p>
            <label>
              <input
                type="checkbox"
                checked={useTuned}
                onChange={(e) => setUseTuned(e.target.checked)}
              />{' '}
              音程のずれを補正して解析する
            </label>
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>AIで解析（ChordMini）</h2>
            <p style={{ fontSize: 13, marginBottom: 8 }}>
              初回はAIモデル（約17MB）を読み込みます。計算はこの端末の中だけで行います。
            </p>
            <button style={buttonStyle} onClick={onAiAnalyze} disabled={aiBusy || busy}>
              {aiBusy ? 'AIで解析中…' : 'AIで解析する'}
            </button>
            {aiStatus && <p style={{ marginTop: 8 }}>{aiStatus}</p>}
            {aiError && <p style={{ marginTop: 8, color: '#d33', whiteSpace: 'pre-wrap' }}>{aiError}</p>}
            {aiResult && (
              <>
                <p style={{ marginTop: 8 }}>
                  AIの準備：{aiResult.loadSec.toFixed(1)} 秒 ／ 音の分析：{aiResult.cqtSec.toFixed(1)} 秒 ／ AI推定：
                  {aiResult.modelSec.toFixed(1)} 秒
                </p>
                <p style={{ marginTop: 8 }}>表示する結果：</p>
                <label style={{ marginRight: 16 }}>
                  <input
                    type="radio"
                    checked={engine === 'simple'}
                    onChange={() => setEngine('simple')}
                  />{' '}
                  簡易方式
                </label>
                <label>
                  <input type="radio" checked={engine === 'ai'} onChange={() => setEngine('ai')} />{' '}
                  AI（ChordMini）
                </label>
              </>
            )}
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>推定キー（上位3つ）</h2>
            {keys.map((k) => (
              <p key={k.name}>
                {k.name}（一致度 {k.correlation.toFixed(2)}）
              </p>
            ))}
          </div>

          <div style={{ ...boxStyle, display: engine === 'simple' ? 'block' : 'none' }}>
            <h2 style={{ fontSize: 18 }}>調整（簡易方式のとき。結果がすぐ変わります）</h2>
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
            <h2 style={{ fontSize: 18 }}>サビの区間を確認</h2>
            <p style={{ marginBottom: 8 }}>
              開始
              <input
                type="number"
                min={0}
                value={rangeStart}
                onChange={(e) => setRangeStart(Number(e.target.value))}
                style={numberStyle}
              />
              秒{'\u3000'}終了
              <input
                type="number"
                min={0}
                value={rangeEnd}
                onChange={(e) => setRangeEnd(Number(e.target.value))}
                style={numberStyle}
              />
              秒
            </p>
            <p style={{ fontSize: 13, marginBottom: 4 }}>この区間で強く鳴っている音（濃い色が上位4音）</p>
            <ChromaBars values={rangeAvg} />
            <p style={{ fontSize: 13, margin: '12px 0 4px' }}>この区間の推定コード</p>
            <p style={{ wordBreak: 'break-word' }}>
              {rangeSegments.length > 0 ? rangeSegments.map((s) => s.label).join(' → ') : '（なし）'}
            </p>
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>いま再生中の位置の12音</h2>
            <p style={{ fontSize: 13, marginBottom: 4 }}>
              {formatTime(currentTime)} ／ 推定コード：
              {activeIndex >= 0 ? segments[activeIndex].label : '—'}
            </p>
            <ChromaBars values={nowChroma} />
          </div>

          <div style={boxStyle}>
            <h2 style={{ fontSize: 18 }}>全体のコード進行（{segments.length}区間）</h2>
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
                    <td style={{ padding: '10px 8px', fontSize: 13 }}>
                      {s.confidence !== undefined ? `確からしさ ${s.confidence.toFixed(2)}` : ''}
                    </td>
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
