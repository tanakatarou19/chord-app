// コード解析の実行係：音声を読み込み → AIで推定 → 区間を整理 → キーを推定 → 曲データに入れる
// 解析中の進み具合は、画面を移っても見られるよう、アプリ全体で1つだけ持つ。
// 音声ファイルは解析に必要な間だけメモリ上で使い、保存しない。AIの計算は、この端末の中だけで行う。

import { useSyncExternalStore } from 'react'
import { estimateKeyFromChords } from '../chords/keyEstimate'
import { cleanSegments, newSegmentId } from '../chords/segmentsEdit'
import { decodeToMono } from '../chordLab/decode'
import { runAiChords } from '../chordLab/aiRunner'
import { updateSong } from '../data/songStore'
import type { AnalysisData } from '../data/types'

export type JobStep = 'decode' | 'prepare' | 'cqt' | 'model'

export const JOB_STEPS: { step: JobStep; text: string }[] = [
  { step: 'decode', text: '音声ファイルを読み込む' },
  { step: 'prepare', text: 'AIの準備（初回だけ時間がかかります）' },
  { step: 'cqt', text: '音の分析' },
  { step: 'model', text: 'AIでコードを推定' },
]

export interface JobState {
  songId: string | null
  running: boolean
  step: JobStep | null
  ratio: number // 現在のステップの進み具合（0〜1）
  doneSteps: JobStep[]
  message: string
  error: string | null
}

const idle: JobState = { songId: null, running: false, step: null, ratio: 0, doneSteps: [], message: '', error: null }
let state: JobState = idle
const listeners = new Set<() => void>()

function set(patch: Partial<JobState>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useAnalysisJob(): JobState {
  return useSyncExternalStore(subscribe, () => state, () => idle)
}

export function getJobState(): JobState {
  return state
}

function heapMb(): number | null {
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
  return mem ? Math.round(mem.usedJSHeapSize / 1024 / 1024) : null
}

function friendlyError(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e)
  if (/decode|EncodingError|unable to decode/i.test(text)) {
    return '音声ファイルを読み取れませんでした。ファイルが壊れていないか、MP3またはWAVか、確認してください。'
  }
  if (/memory|alloc|out of/i.test(text)) {
    return '端末のメモリが足りなくなりました。ほかのアプリやタブを閉じてから、もう一度お試しください。'
  }
  return `解析に失敗しました：${text}`
}

// 解析を実行して、結果を曲データに入れる。すでに実行中のときは何もしない
export async function startAnalysis(songId: string, file: File): Promise<void> {
  if (state.running) return
  state = { ...idle, songId, running: true, step: 'decode', message: '音声ファイルを読み込み中…' }
  set({})
  try {
    const t0 = performance.now()
    const decoded = await decodeToMono(file)
    const decodeSec = (performance.now() - t0) / 1000
    set({ doneSteps: ['decode'], step: 'prepare', ratio: 0, message: 'AIを準備中…' })

    const done: JobStep[] = ['decode']
    let current: JobStep = 'prepare'
    const ai = await runAiChords(
      decoded.samples,
      (message) => set({ message }),
      (stage, ratio) => {
        if (stage !== current) {
          done.push(current)
          current = stage
          set({ doneSteps: [...done], step: stage, ratio })
        } else {
          set({ ratio })
        }
      },
    )

    const raw = ai.segments.map((s) => ({
      id: newSegmentId(),
      start: s.start,
      end: s.end,
      label: s.label,
      confidence: s.confidence ?? null,
      edited: false,
    }))
    const segments = cleanSegments(raw)
    const keyCandidates = estimateKeyFromChords(segments)
    const analysis: AnalysisData = {
      analyzedAt: new Date().toISOString(),
      durationSec: decoded.durationSec,
      segments,
      keyCandidates,
      key: keyCandidates[0]?.name ?? null,
      timing: { decodeSec, loadSec: ai.loadSec, cqtSec: ai.cqtSec, modelSec: ai.modelSec, heapMb: heapMb() },
    }
    updateSong(songId, { analysis, key: analysis.key })
    state = { ...idle, songId }
    set({})
  } catch (e) {
    state = { ...idle, songId, error: friendlyError(e) }
    set({})
  }
}
