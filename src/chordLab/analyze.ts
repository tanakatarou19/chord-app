// コード解析の実験用ロジック（画面に依存しない部分）
// 方式：音の高さの成分（クロマ）を取り出し、コードの型と照合して、切り替わりにくさを加味して決める

export interface ChordSegment {
  start: number // 秒
  end: number // 秒
  label: string // 例: "C", "Em", "B7"
}

export interface ChromaResult {
  chroma: Float32Array // フレーム数 × 12（C, C#, D ... B）。各フレームは長さ1に正規化済み
  frames: number
  hopSec: number
  centerOffsetSec: number // フレーム先頭から中心までの秒数
  durationSec: number
}

export interface KeyCandidate {
  name: string // 例: "G major" / "E minor"
  correlation: number
}

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const FFT_SIZE = 8192
const HOP_SIZE = 2048
const MIN_FREQ = 82
const MAX_FREQ = 2000
const SEVENTH_BIAS = 0.04 // 7thコードは、はっきりしているときだけ選ばれるよう少し不利にする

// ---------- FFT（音を周波数ごとの強さに分解する計算）----------
function createFft(n: number) {
  const levels = Math.round(Math.log2(n))
  if (1 << levels !== n) throw new Error('FFTのサイズは2のべき乗にしてください')
  const cosT = new Float64Array(n / 2)
  const sinT = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i++) {
    cosT[i] = Math.cos((2 * Math.PI * i) / n)
    sinT[i] = Math.sin((2 * Math.PI * i) / n)
  }
  const rev = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    let x = i
    let r = 0
    for (let b = 0; b < levels; b++) {
      r = (r << 1) | (x & 1)
      x >>= 1
    }
    rev[i] = r
  }
  return (re: Float64Array, im: Float64Array) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i]
      if (j > i) {
        let t = re[i]
        re[i] = re[j]
        re[j] = t
        t = im[i]
        im[i] = im[j]
        im[j] = t
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1
      const step = n / size
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half
          const tre = re[l] * cosT[k] + im[l] * sinT[k]
          const tim = -re[l] * sinT[k] + im[l] * cosT[k]
          re[l] = re[j] - tre
          im[l] = im[j] - tim
          re[j] += tre
          im[j] += tim
        }
      }
    }
  }
}

function yieldToUi() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0))
}

// ---------- クロマ（12音ごとの強さ）を計算 ----------
export async function computeChroma(
  samples: Float32Array,
  sampleRate: number,
  tuning = 0, // 音程のずれ（半音単位。+0.3なら標準より30セント高い）
  onProgress?: (ratio: number) => void,
): Promise<ChromaResult> {
  if (samples.length < FFT_SIZE) {
    throw new Error('音声が短すぎて解析できません（約0.4秒以上が必要です）')
  }
  const frames = Math.floor((samples.length - FFT_SIZE) / HOP_SIZE) + 1
  const fft = createFft(FFT_SIZE)
  const window = new Float64Array(FFT_SIZE)
  for (let i = 0; i < FFT_SIZE; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1))
  }

  // 周波数の山（ビン）ごとに、どの音名に属するかを事前に決める
  const binLo = Math.ceil((MIN_FREQ * FFT_SIZE) / sampleRate)
  const binHi = Math.min(Math.floor((MAX_FREQ * FFT_SIZE) / sampleRate), FFT_SIZE / 2 - 1)
  const binPc = new Int8Array(FFT_SIZE / 2).fill(-1)
  for (let b = binLo; b <= binHi; b++) {
    const freq = (b * sampleRate) / FFT_SIZE
    const pitch = 69 + 12 * Math.log2(freq / 440) - tuning
    const nearest = Math.round(pitch)
    if (Math.abs(pitch - nearest) <= 0.4) {
      binPc[b] = ((nearest % 12) + 12) % 12
    }
  }

  const chroma = new Float32Array(frames * 12)
  const re = new Float64Array(FFT_SIZE)
  const im = new Float64Array(FFT_SIZE)
  for (let f = 0; f < frames; f++) {
    const offset = f * HOP_SIZE
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = samples[offset + i] * window[i]
      im[i] = 0
    }
    fft(re, im)
    const acc = new Float64Array(12)
    for (let b = binLo; b <= binHi; b++) {
      const pc = binPc[b]
      if (pc < 0) continue
      acc[pc] += Math.pow(Math.hypot(re[b], im[b]), 0.5) // 強すぎる音に引きずられないよう圧縮
    }
    let norm = 0
    for (let p = 0; p < 12; p++) norm += acc[p] * acc[p]
    norm = Math.sqrt(norm)
    if (norm > 1e-6) {
      for (let p = 0; p < 12; p++) chroma[f * 12 + p] = acc[p] / norm
    }
    if (f % 64 === 0) {
      onProgress?.(f / frames)
      await yieldToUi()
    }
  }
  onProgress?.(1)
  return {
    chroma,
    frames,
    hopSec: HOP_SIZE / sampleRate,
    centerOffsetSec: FFT_SIZE / 2 / sampleRate,
    durationSec: samples.length / sampleRate,
  }
}

// ---------- コードの型（テンプレート）----------
interface Template {
  label: string
  vec: Float32Array
  bias: number
}

function buildTemplates(include7: boolean): Template[] {
  const defs: { suffix: string; notes: [number, number][]; bias: number }[] = [
    { suffix: '', notes: [[0, 1], [4, 0.9], [7, 0.9]], bias: 0 },
    { suffix: 'm', notes: [[0, 1], [3, 0.9], [7, 0.9]], bias: 0 },
  ]
  if (include7) {
    defs.push({
      suffix: '7',
      notes: [[0, 1], [4, 0.9], [7, 0.8], [10, 0.8]],
      bias: SEVENTH_BIAS,
    })
  }
  const list: Template[] = []
  for (const def of defs) {
    for (let root = 0; root < 12; root++) {
      const vec = new Float32Array(12)
      for (const [interval, weight] of def.notes) vec[(root + interval) % 12] = weight
      let norm = 0
      for (let p = 0; p < 12; p++) norm += vec[p] * vec[p]
      norm = Math.sqrt(norm)
      for (let p = 0; p < 12; p++) vec[p] /= norm
      list.push({ label: NOTE_NAMES[root] + def.suffix, vec, bias: def.bias })
    }
  }
  return list
}

// ---------- コードの推定 ----------
export interface ChordOptions {
  penalty: number // 大きいほどコードが切り替わりにくい
  include7: boolean
}

export function estimateChords(res: ChromaResult, options: ChordOptions): ChordSegment[] {
  const { frames, chroma } = res
  const templates = buildTemplates(options.include7)
  const S = templates.length

  // 前後2フレームで平均してノイズを減らす
  const smooth = new Float32Array(frames * 12)
  for (let f = 0; f < frames; f++) {
    const a = Math.max(0, f - 2)
    const b = Math.min(frames - 1, f + 2)
    for (let p = 0; p < 12; p++) {
      let sum = 0
      for (let g = a; g <= b; g++) sum += chroma[g * 12 + p]
      smooth[f * 12 + p] = sum / (b - a + 1)
    }
  }

  // ビタビ法：各フレームの「似ている度」と「切り替えの不利さ」から、全体で最も良い並びを選ぶ
  const emission = (f: number, s: number) => {
    const t = templates[s]
    let dot = 0
    let norm = 0
    for (let p = 0; p < 12; p++) {
      const v = smooth[f * 12 + p]
      dot += v * t.vec[p]
      norm += v * v
    }
    norm = Math.sqrt(norm)
    return (norm > 1e-6 ? dot / norm : 0) - t.bias
  }

  let prev = new Float64Array(S)
  let cur = new Float64Array(S)
  const from = new Int16Array(frames * S)
  for (let s = 0; s < S; s++) prev[s] = emission(0, s)
  for (let f = 1; f < frames; f++) {
    let best = 0
    for (let s = 1; s < S; s++) if (prev[s] > prev[best]) best = s
    for (let s = 0; s < S; s++) {
      const stay = prev[s]
      const move = prev[best] - options.penalty
      if (stay >= move) {
        cur[s] = stay + emission(f, s)
        from[f * S + s] = s
      } else {
        cur[s] = move + emission(f, s)
        from[f * S + s] = best
      }
    }
    const tmp = prev
    prev = cur
    cur = tmp
  }
  let state = 0
  for (let s = 1; s < S; s++) if (prev[s] > prev[state]) state = s
  const path = new Int16Array(frames)
  for (let f = frames - 1; f >= 0; f--) {
    path[f] = state
    state = from[f * S + state]
  }

  // 同じコードが続く区間をまとめる
  const segments: ChordSegment[] = []
  let startFrame = 0
  for (let f = 1; f <= frames; f++) {
    if (f === frames || path[f] !== path[startFrame]) {
      const start = startFrame === 0 ? 0 : res.centerOffsetSec + startFrame * res.hopSec - res.hopSec / 2
      const end = f === frames ? res.durationSec : res.centerOffsetSec + f * res.hopSec - res.hopSec / 2
      segments.push({ start, end, label: templates[path[startFrame]].label })
      startFrame = f
    }
  }
  return segments
}

// ---------- キーの推定（Krumhansl-Schmuckler法）----------
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

function pearson(a: number[], b: number[]) {
  const n = a.length
  const ma = a.reduce((x, y) => x + y, 0) / n
  const mb = b.reduce((x, y) => x + y, 0) / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb)
    da += (a[i] - ma) ** 2
    db += (b[i] - mb) ** 2
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0
}

export function estimateKey(res: ChromaResult): KeyCandidate[] {
  const total = new Array<number>(12).fill(0)
  for (let f = 0; f < res.frames; f++) {
    for (let p = 0; p < 12; p++) total[p] += res.chroma[f * 12 + p]
  }
  const candidates: KeyCandidate[] = []
  for (let tonic = 0; tonic < 12; tonic++) {
    const rotate = (profile: number[]) => profile.map((_, i) => profile[(i - tonic + 12) % 12])
    candidates.push({ name: `${NOTE_NAMES[tonic]} major`, correlation: pearson(total, rotate(MAJOR_PROFILE)) })
    candidates.push({ name: `${NOTE_NAMES[tonic]} minor`, correlation: pearson(total, rotate(MINOR_PROFILE)) })
  }
  candidates.sort((x, y) => y.correlation - x.correlation)
  return candidates.slice(0, 3)
}


// ---------- 音程のずれ（チューニング）の推定 ----------
export interface TuningResult {
  offsetSemitones: number // -0.5〜+0.5。+0.30なら標準（A=440Hz）より30セント高い
  strength: number // 0〜1。大きいほど、ずれの推定が確からしい
}

export async function estimateTuning(samples: Float32Array, sampleRate: number): Promise<TuningResult> {
  if (samples.length < FFT_SIZE) return { offsetSemitones: 0, strength: 0 }
  const frames = Math.floor((samples.length - FFT_SIZE) / HOP_SIZE) + 1
  const fft = createFft(FFT_SIZE)
  const win = new Float64Array(FFT_SIZE)
  for (let i = 0; i < FFT_SIZE; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1))
  const re = new Float64Array(FFT_SIZE)
  const im = new Float64Array(FFT_SIZE)
  const mag = new Float64Array(FFT_SIZE / 2)
  const loBin = Math.ceil((150 * FFT_SIZE) / sampleRate)
  const hiBin = Math.min(Math.floor((1500 * FFT_SIZE) / sampleRate), FFT_SIZE / 2 - 2)
  let sumCos = 0
  let sumSin = 0
  let sumWeight = 0
  const stride = 4 // 計算を軽くするため、4フレームごとに調べる
  for (let f = 0; f < frames; f += stride) {
    const offset = f * HOP_SIZE
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = samples[offset + i] * win[i]
      im[i] = 0
    }
    fft(re, im)
    let max = 0
    for (let b = loBin - 1; b <= hiBin + 1; b++) {
      mag[b] = Math.hypot(re[b], im[b])
      if (mag[b] > max) max = mag[b]
    }
    if (max < 1e-6) continue
    for (let b = loBin; b <= hiBin; b++) {
      const m = mag[b]
      if (m < 0.1 * max || m <= mag[b - 1] || m < mag[b + 1]) continue
      const a = Math.log(mag[b - 1] + 1e-12)
      const c = Math.log(mag[b + 1] + 1e-12)
      const mid = Math.log(m + 1e-12)
      const denom = a - 2 * mid + c
      const delta = denom < 0 ? (0.5 * (a - c)) / denom : 0
      const freq = ((b + delta) * sampleRate) / FFT_SIZE
      const pitch = 69 + 12 * Math.log2(freq / 440)
      const dev = pitch - Math.round(pitch) // -0.5〜+0.5
      const w = Math.sqrt(m)
      sumCos += w * Math.cos(2 * Math.PI * dev)
      sumSin += w * Math.sin(2 * Math.PI * dev)
      sumWeight += w
    }
    if ((f / stride) % 32 === 0) await yieldToUi()
  }
  if (sumWeight <= 0) return { offsetSemitones: 0, strength: 0 }
  return {
    offsetSemitones: Math.atan2(sumSin, sumCos) / (2 * Math.PI),
    strength: Math.hypot(sumCos, sumSin) / sumWeight,
  }
}

// ---------- 表示用の補助 ----------
// 指定した区間（秒）の、12音の強さの平均
export function averageChroma(res: ChromaResult, startSec: number, endSec: number): number[] {
  const out = new Array<number>(12).fill(0)
  let count = 0
  for (let f = 0; f < res.frames; f++) {
    const t = res.centerOffsetSec + f * res.hopSec
    if (t < startSec || t > endSec) continue
    for (let p = 0; p < 12; p++) out[p] += res.chroma[f * 12 + p]
    count++
  }
  return count > 0 ? out.map((v) => v / count) : out
}

// 指定した時刻の、12音の強さ
export function chromaAt(res: ChromaResult, sec: number): number[] {
  const f = Math.min(res.frames - 1, Math.max(0, Math.round((sec - res.centerOffsetSec) / res.hopSec)))
  return Array.from(res.chroma.slice(f * 12, f * 12 + 12))
}
