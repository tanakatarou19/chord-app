// ChordMini用の特徴量（log-CQT）を、ブラウザのCPUだけで計算する
// 計算手順は、musetric（MIT License, © 2020-2026 Vladlen Popelenkov）の packages/cqt の
// GPU版シェーダー（frame / project / downsample）と同じ内容を、CPU向けに書き直したものです。
// 係数やフィルターは、配布されている cqt-plan.bin（librosa 0.11.0由来）をそのまま使います。

import { createFft } from './fft'
import { getCqtFrameCount } from './cqt/frameCount.es'
import type { CqtPlan } from './cqt/plan.es'

const FFT_SIZE = 512
const LOG_FLOOR = 0.000001

function yieldToUi() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0))
}

// 半帯域フィルターで、サンプル数を半分にする（ブラウザが固まらないよう、途中で処理を譲る）
async function downsample(
  input: Float32Array,
  tapCount: number,
  half: Float32Array,
  gain: number,
  delay: number,
): Promise<Float32Array> {
  const outCount = Math.ceil(input.length / 2)
  const out = new Float32Array(outCount)
  const n = input.length
  void tapCount
  for (let o = 0; o < outCount; o++) {
    const c = o * 2
    let sum = 0
    if (c - delay >= 0 && c + delay < n) {
      sum = half[0] * input[c]
      for (let k = 1; k <= delay; k++) sum += half[k] * (input[c - k] + input[c + k])
    } else {
      for (let k = -delay; k <= delay; k++) {
        const idx = c + k
        if (idx >= 0 && idx < n) sum += half[Math.abs(k)] * input[idx]
      }
    }
    out[o] = sum * gain
    if (o % 200000 === 199999) await yieldToUi()
  }
  return out
}

export interface CqtFeatures {
  features: Float32Array // フレーム数 × nBins。log(|CQT| + 1e-6)
  frameCount: number
  nBins: number
}

export async function computeLogCqt(
  samples: Float32Array,
  plan: CqtPlan,
  onProgress?: (ratio: number) => void,
): Promise<CqtFeatures> {
  if (plan.octaves.some((o) => o.fftSize !== FFT_SIZE)) {
    throw new Error('このCQTプランは512点FFTのみ対応しています')
  }
  const { nBins } = plan.config
  const frameCount = getCqtFrameCount(samples.length, plan)
  const features = new Float32Array(frameCount * nBins)
  const fft = createFft(FFT_SIZE)
  const re = new Float64Array(FFT_SIZE)
  const im = new Float64Array(FFT_SIZE)
  const { tapCount, halfCoefficients, gain, delay } = plan.downsample
  const logOutput = plan.config.output === 'logMagnitude'

  // 最初の間引き（early downsample）
  let current = samples
  for (let i = 0; i < plan.earlyDownsampleCount; i++) {
    current = await downsample(current, tapCount, halfCoefficients, gain, delay)
  }

  for (const octave of plan.octaves) {
    if (octave.index > 0) {
      current = await downsample(current, tapCount, halfCoefficients, gain, delay)
    }
    const n = current.length
    const hop = octave.hopLength
    const half = FFT_SIZE / 2
    for (let f = 0; f < frameCount; f++) {
      for (let j = 0; j < FFT_SIZE; j++) {
        const idx = f * hop + j - half
        re[j] = idx >= 0 && idx < n ? current[idx] : 0
        im[j] = 0
      }
      fft(re, im)
      for (let b = octave.binStart; b < octave.binStart + octave.binCount; b++) {
        let sumRe = 0
        let sumIm = 0
        const start = plan.rowOffsets[b]
        const end = plan.rowOffsets[b + 1]
        for (let k = start; k < end; k++) {
          const fb = plan.fftBins[k]
          const cr = plan.coefficients[2 * k]
          const ci = plan.coefficients[2 * k + 1]
          sumRe += cr * re[fb] - ci * im[fb]
          sumIm += cr * im[fb] + ci * re[fb]
        }
        const mag = Math.hypot(sumRe, sumIm)
        features[f * nBins + b] = logOutput ? Math.log(mag + LOG_FLOOR) : mag
      }
      if (f % 256 === 0) await yieldToUi()
    }
    onProgress?.((octave.index + 1) / plan.octaves.length)
  }
  if (!logOutput) {
    for (let i = 0; i < features.length; i++) features[i] = Math.log(features[i] + LOG_FLOOR)
  }
  return { features, frameCount, nBins }
}
