// ChordMini（ChordNet 2E1D, MIT License）による、AIでのコード推定
// 流れ：音声(22050Hz・モノラル) → log-CQT特徴量（CPUで計算） → AIモデル（ONNX） → 平滑化 → コード区間
// モデルの入出力の取り決めは、musetric/chordmini-onnx（MIT License）の公開情報に従っています。

import { chordVocab } from './chordVocab'
import { CQT_PLAN_BASE64 } from './cqtPlanData'
import { decodeCqtPlanArtifact } from './cqt/planDecode.es'
import type { CqtPlan } from './cqt/plan.es'
import { computeLogCqt } from './cqtCpu'
import type { ChordSegment } from './analyze'

type OrtModule = typeof import('onnxruntime-web')
export type OrtSession = Awaited<ReturnType<OrtModule['InferenceSession']['create']>>

export const MODEL_BYTES = 17080550 // chordnet.onnx のサイズ（読み込みの確認用）
const SEQ = 108 // 1回に見るフレーム数
const BINS = 144
const CHORDS = 170
const WINDOWS_PER_RUN = 16
const SMOOTH_RADIUS = 4

export type Stage = 'cqt' | 'model' | 'post'

export function getCqtPlan(): CqtPlan {
  const binary = atob(CQT_PLAN_BASE64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return decodeCqtPlanArtifact(bytes)
}

// "C:min" → "Cm" のように、ギターの譜面で見慣れた表記にする
export function displayLabel(raw: string): string {
  if (raw === 'N') return 'N.C.'
  if (raw === 'X') return '?'
  const i = raw.indexOf(':')
  if (i < 0) return raw
  const root = raw.slice(0, i)
  const q = raw.slice(i + 1)
  const map: Record<string, string> = {
    min: 'm', dim: 'dim', aug: 'aug', min6: 'm6', maj6: '6', min7: 'm7', minmaj7: 'mM7',
    maj7: 'maj7', '7': '7', dim7: 'dim7', hdim7: 'm7(b5)', sus2: 'sus2', sus4: 'sus4',
  }
  return root + (map[q] ?? `:${q}`)
}

export async function createChordSession(ort: OrtModule, modelBytes: Uint8Array): Promise<OrtSession> {
  return ort.InferenceSession.create(modelBytes, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  })
}

function yieldToUi() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0))
}

export interface RecognizeResult {
  segments: ChordSegment[]
  frameCount: number
  cqtSec: number
  modelSec: number
}

export async function recognizeChords(
  ort: OrtModule,
  session: OrtSession,
  samples: Float32Array, // 22050Hz・モノラル（左右の平均）であること
  onProgress?: (stage: Stage, ratio: number) => void,
): Promise<RecognizeResult> {
  const plan = getCqtPlan()
  const t0 = performance.now()
  const { features, frameCount } = await computeLogCqt(samples, plan, (r) => onProgress?.('cqt', r))
  const t1 = performance.now()

  // 108フレームずつの窓に区切り、16窓ずつモデルに渡す（足りない分は0で埋める）
  const windowCount = Math.ceil(frameCount / SEQ)
  const runCount = Math.ceil(windowCount / WINDOWS_PER_RUN)
  const paddedWindows = runCount * WINDOWS_PER_RUN
  const input = new Float32Array(paddedWindows * SEQ * BINS)
  input.set(features)
  const logits = new Float32Array(paddedWindows * SEQ * CHORDS)
  const runIn = WINDOWS_PER_RUN * SEQ * BINS
  const runOut = WINDOWS_PER_RUN * SEQ * CHORDS
  for (let r = 0; r < runCount; r++) {
    onProgress?.('model', r / runCount)
    await yieldToUi()
    const tensor = new ort.Tensor('float32', input.slice(r * runIn, (r + 1) * runIn), [WINDOWS_PER_RUN, SEQ, BINS])
    const out = await session.run({ features: tensor })
    const data = out.logits?.data
    if (!(data instanceof Float32Array) || data.length !== runOut) {
      throw new Error('AIモデルの出力の形が想定と違います')
    }
    logits.set(data, r * runOut)
  }
  onProgress?.('model', 1)
  const t2 = performance.now()

  // 同じ窓の中で前後4フレームの平均を取り、最も高いコードを選ぶ
  const indices = new Int32Array(frameCount)
  const conf = new Float32Array(frameCount)
  const avg = new Float64Array(CHORDS)
  for (let f = 0; f < frameCount; f++) {
    const w = Math.floor(f / SEQ)
    const local = f % SEQ
    const lo = Math.max(0, local - SMOOTH_RADIUS)
    const hi = Math.min(SEQ - 1, local + SMOOTH_RADIUS)
    const n = hi - lo + 1
    avg.fill(0)
    for (let k = lo; k <= hi; k++) {
      const base = (w * SEQ + k) * CHORDS
      for (let c = 0; c < CHORDS; c++) avg[c] += logits[base + c]
    }
    let best = 0
    for (let c = 1; c < CHORDS; c++) if (avg[c] > avg[best]) best = c
    let sumExp = 0
    for (let c = 0; c < CHORDS; c++) sumExp += Math.exp((avg[c] - avg[best]) / n)
    indices[f] = best
    conf[f] = 1 / sumExp
    if (f % 500 === 499) await yieldToUi()
  }

  // 同じコードが続く区間にまとめる
  const frameDuration = plan.config.hopLength / plan.config.sampleRate
  const durationSec = samples.length / plan.config.sampleRate
  const segments: ChordSegment[] = []
  let startFrame = 0
  for (let f = 1; f <= frameCount; f++) {
    if (f === frameCount || indices[f] !== indices[startFrame]) {
      let sum = 0
      for (let k = startFrame; k < f; k++) sum += conf[k]
      segments.push({
        start: startFrame === 0 ? 0 : (startFrame - 0.5) * frameDuration,
        end: f === frameCount ? durationSec : (f - 0.5) * frameDuration,
        label: displayLabel(chordVocab[indices[startFrame]] ?? 'N'),
        confidence: sum / (f - startFrame),
      })
      startFrame = f
    }
  }
  onProgress?.('post', 1)
  return { segments, frameCount, cqtSec: (t1 - t0) / 1000, modelSec: (t2 - t1) / 1000 }
}
