// 音声の読み込みと再生（STEP 2）
// ・音声ファイルは、再生に必要な間だけメモリ上で扱い、IndexedDBやCache Storageには保存しません
// ・元のファイルは読み取るだけで、変更も削除もしません
// ・アプリ全体で1つの「再生係」を共有します（画面を移っても、再生の状態を保てるように）

import { useSyncExternalStore } from 'react'

export type AudioStatus = 'none' | 'loading' | 'ready' | 'error'

export interface AudioState {
  songId: string | null // どの曲の音声か
  fileName: string | null
  status: AudioStatus
  errorMessage: string | null
  duration: number // 秒（不明なときは0）
  currentTime: number
  playing: boolean
  volume: number // 0〜1
  rate: number // 再生速度（1が標準）
}

const initialState: AudioState = {
  songId: null,
  fileName: null,
  status: 'none',
  errorMessage: null,
  duration: 0,
  currentTime: 0,
  playing: false,
  volume: 1,
  rate: 1,
}

let state: AudioState = initialState
const listeners = new Set<() => void>()

function setState(patch: Partial<AudioState>) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

let audio: HTMLAudioElement | null = null
let objectUrl: string | null = null
let currentFile: File | null = null // 解析のために、読み込み中のファイルへの参照だけ持つ（メモリ上のみ。保存はしない）
let rafId = 0
let lastTick = 0

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const

// ---------- ファイルの確認 ----------
const OK_EXTENSIONS = ['mp3', 'wav', 'wave']
const OK_MIME_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave']

// 問題があれば、日本語の説明を返す（問題なければ null）
export function validateAudioFile(file: File): string | null {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? ''
  const okByName = OK_EXTENSIONS.includes(ext)
  const okByType = OK_MIME_TYPES.includes(file.type.toLowerCase())
  if (!okByName && !okByType) {
    return `「${file.name}」は対応していない形式です。MP3またはWAVのファイルを選んでください。`
  }
  if (file.size === 0) {
    return `「${file.name}」は中身が空のファイルです。別のファイルを選んでください。`
  }
  return null
}

function mediaErrorMessage(code: number | undefined): string {
  switch (code) {
    case 1:
      return '音声の読み込みが中断されました。もう一度ファイルを選んでください。'
    case 2:
      return '音声ファイルの読み込み中に問題が起きました。もう一度ファイルを選んでください。'
    case 3:
      return '音声ファイルを再生できません（ファイルが壊れている可能性があります）。別のファイルをお試しください。'
    case 4:
      return 'この音声ファイルは、この端末では再生できない形式です。MP3またはWAVのファイルを選んでください。'
    default:
      return '音声ファイルを読み込めませんでした。別のファイルをお試しください。'
  }
}

// ---------- 再生係（HTMLAudioElement）----------
function startTick() {
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(tick)
}

function stopTick() {
  cancelAnimationFrame(rafId)
}

// 再生中は、約0.1秒ごとに再生位置を画面へ伝える
function tick(now: number) {
  if (!audio || !state.playing) return
  if (now - lastTick >= 100) {
    lastTick = now
    setState({ currentTime: audio.currentTime })
  }
  rafId = requestAnimationFrame(tick)
}

function getAudio(): HTMLAudioElement {
  if (audio) return audio
  const el = new Audio()
  el.preload = 'metadata'
  el.volume = state.volume
  el.playbackRate = state.rate
  el.preservesPitch = true // 速度を変えても、音の高さが変わらないようにする

  el.addEventListener('loadedmetadata', () => {
    if (!objectUrl) return
    setState({
      status: 'ready',
      errorMessage: null,
      duration: Number.isFinite(el.duration) ? el.duration : 0,
      currentTime: 0,
    })
  })
  el.addEventListener('durationchange', () => {
    if (objectUrl && Number.isFinite(el.duration)) setState({ duration: el.duration })
  })
  el.addEventListener('timeupdate', () => {
    if (objectUrl && !state.playing) setState({ currentTime: el.currentTime })
  })
  el.addEventListener('play', () => {
    if (!objectUrl) return
    setState({ playing: true, errorMessage: null })
    startTick()
  })
  el.addEventListener('pause', () => {
    stopTick()
    if (objectUrl) setState({ playing: false, currentTime: el.currentTime })
  })
  el.addEventListener('ended', () => {
    stopTick()
    if (objectUrl) setState({ playing: false, currentTime: el.currentTime })
  })
  el.addEventListener('error', () => {
    if (!objectUrl) return // ファイルを外したときに出る不要なエラーは無視
    stopTick()
    setState({ status: 'error', playing: false, errorMessage: mediaErrorMessage(el.error?.code) })
  })
  audio = el
  return el
}

function releaseCurrent() {
  currentFile = null
  stopTick()
  const url = objectUrl
  objectUrl = null // 先に空にして、外したときの不要なイベントを無視できるようにする
  if (audio) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  if (url) URL.revokeObjectURL(url)
}

// ---------- 操作 ----------
export function loadAudio(songId: string, file: File) {
  releaseCurrent()
  const base = { songId, fileName: file.name, duration: 0, currentTime: 0, playing: false }
  const problem = validateAudioFile(file)
  if (problem) {
    setState({ ...base, status: 'error', errorMessage: problem })
    return
  }
  const el = getAudio()
  currentFile = file
  objectUrl = URL.createObjectURL(file)
  setState({ ...base, status: 'loading', errorMessage: null })
  el.src = objectUrl
  el.load()
}

export async function playAudio() {
  if (!audio || state.status !== 'ready') return
  try {
    await audio.play()
  } catch {
    setState({ errorMessage: '再生を始められませんでした。もう一度、再生ボタンを押してください。' })
  }
}

export function pauseAudio() {
  audio?.pause()
}

export async function toggleAudio() {
  if (state.playing) pauseAudio()
  else await playAudio()
}

export function seekTo(sec: number) {
  if (!audio || state.status !== 'ready') return
  const max = state.duration > 0 ? state.duration : Number.isFinite(audio.duration) ? audio.duration : 0
  const next = Math.min(Math.max(0, sec), max)
  audio.currentTime = next
  setState({ currentTime: next })
}

// いまの再生位置（タップで時間を合わせるときのために、再生係から直接読む）
export function getCurrentTime(): number {
  return audio ? audio.currentTime : state.currentTime
}

export function seekBy(deltaSec: number) {
  seekTo((audio?.currentTime ?? 0) + deltaSec)
}

export function setVolume(volume: number) {
  const v = Math.min(1, Math.max(0, volume))
  if (audio) audio.volume = v
  setState({ volume: v })
}

export function setRate(rate: number) {
  if (audio) audio.playbackRate = rate
  setState({ rate })
}

// ---------- 画面から使うための部品 ----------
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// その曲の音声ファイルを、解析のために取り出す（読み込めているときだけ）
export function getLoadedAudioFile(songId: string): File | null {
  return state.songId === songId && state.status === 'ready' ? currentFile : null
}

// 現在の状態をそのまま読む（動作確認用）
export function getAudioState(): AudioState {
  return state
}

export function useAudioSession(): AudioState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => initialState,
  )
}
