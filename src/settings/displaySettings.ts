// 表示の設定（コード名を、AIの答えのまま出すか、基本の形に簡略化するか）
// この端末のブラウザに、設定の値だけを控えます（曲データや音声ではありません）
import { useSyncExternalStore } from 'react'
import type { ChordDisplayMode } from '../chords/chordNames'

const STORAGE_KEY = 'chordApp.chordDisplayMode'

function readInitial(): ChordDisplayMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'simple' ? 'simple' : 'detailed'
  } catch {
    return 'detailed' // 読めないときは、初期設定（AIの答えのまま）
  }
}

let mode: ChordDisplayMode = readInitial()
const listeners = new Set<() => void>()

export function getChordDisplayMode(): ChordDisplayMode {
  return mode
}

export function setChordDisplayMode(next: ChordDisplayMode) {
  mode = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // 控えられなくても、この画面を開いている間は設定が効く
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useChordDisplayMode(): ChordDisplayMode {
  return useSyncExternalStore(
    subscribe,
    () => mode,
    () => mode,
  )
}
