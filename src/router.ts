// とても小さな画面切り替え（ハッシュ方式：アドレスの # より後ろで画面を決める）
// 例）#/ 曲一覧、#/new 新規作成、#/song/ID 編集画面。スマホの「戻る」操作にも自然に対応します。
import { useSyncExternalStore } from 'react'

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

function getSnapshot() {
  return window.location.hash
}

export function useHashPath(): string {
  const hash = useSyncExternalStore(subscribe, getSnapshot, () => '')
  const path = hash.replace(/^#/, '')
  return path === '' ? '/' : path
}

export function navigate(path: string) {
  window.location.hash = path
}
