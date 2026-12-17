// ブラウザ上でAI（ChordMini）を動かす部分：AIの実行部品とモデルファイルを読み込んで、解析を実行する
// AIの計算は、この端末の中だけで行われます（音声も結果も外部には送られません）

import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { MODEL_BYTES, createChordSession, recognizeChords } from './chordmini'
import type { OrtSession, RecognizeResult } from './chordmini'

type OrtModule = typeof import('onnxruntime-web')
let cached: { ort: OrtModule; session: OrtSession } | null = null

export interface AiResult extends RecognizeResult {
  loadSec: number
}

export type AiProgressStage = 'prepare' | 'cqt' | 'model'

export async function runAiChords(
  samples: Float32Array,
  onStatus: (text: string) => void,
  onProgress?: (stage: AiProgressStage, ratio: number) => void,
): Promise<AiResult> {
  const t0 = performance.now()
  if (!cached) {
    onProgress?.('prepare', 0)
    onStatus('AIの部品を読み込み中…')
    const ort = (await import('onnxruntime-web/wasm')) as unknown as OrtModule
    ort.env.wasm.wasmPaths = { wasm: ortWasmUrl }
    ort.env.wasm.numThreads = 1

    onStatus('AIモデル（約17MB）を読み込み中…')
    onProgress?.('prepare', 0.2)
    const url = `${import.meta.env.BASE_URL}models/chordnet.onnx`
    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(
        `AIモデルのファイルが見つかりません（${res.status}）。public/models/chordnet.onnx を置いてから、もう一度公開してください。`,
      )
    }
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.byteLength !== MODEL_BYTES) {
      throw new Error(
        `AIモデルのファイルの大きさが想定と違います（${bytes.byteLength}バイト。正しくは${MODEL_BYTES}バイト）。ダウンロードをやり直してください。`,
      )
    }
    onStatus('AIモデルを準備中…')
    onProgress?.('prepare', 0.8)
    const session = await createChordSession(ort, bytes)
    cached = { ort, session }
  }
  onProgress?.('prepare', 1)
  const loadSec = (performance.now() - t0) / 1000
  const result = await recognizeChords(cached.ort, cached.session, samples, (stage, ratio) => {
    const pct = Math.round(ratio * 100)
    if (stage === 'cqt' || stage === 'model') onProgress?.(stage, ratio)
    if (stage === 'cqt') onStatus(`音の分析中… ${pct}%（画面を開いたままにしてください）`)
    else if (stage === 'model') {
      onStatus(`AIで推定中… ${pct}%（この間、画面が数秒止まることがあります）`)
    }
  })
  return { ...result, loadSec }
}
