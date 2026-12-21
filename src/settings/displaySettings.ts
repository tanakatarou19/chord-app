// 表示の設定（コード名を、AIの答えのまま出すか、基本の形に簡略化するか）
// この端末のブラウザに、設定の値だけを控えます（曲データや音声ではありません）
import { useSyncExternalStore } from 'react'
import type { ChordDisplayMode } from '../chords/chordNames'
import type { ChordBasis } from '../chords/transpose'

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

// 歌詞の上に出すコード：押さえる形（カポ基準）／鳴るコード（実音）
const BASIS_KEY = 'chordApp.chordBasis'
function readBasis(): ChordBasis {
  try {
    return localStorage.getItem(BASIS_KEY) === 'sound' ? 'sound' : 'shape'
  } catch {
    return 'shape'
  }
}
let basis: ChordBasis = readBasis()
const basisListeners = new Set<() => void>()
export function setChordBasis(next: ChordBasis) {
  basis = next
  try {
    localStorage.setItem(BASIS_KEY, next)
  } catch {
    // 控えられなくても、この画面を開いている間は設定が効く
  }
  for (const l of basisListeners) l()
}
export function useChordBasis(): ChordBasis {
  return useSyncExternalStore(
    (l) => {
      basisListeners.add(l)
      return () => {
        basisListeners.delete(l)
      }
    },
    () => basis,
    () => basis,
  )
}
