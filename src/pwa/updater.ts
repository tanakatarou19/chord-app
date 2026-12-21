// アプリ（PWA）の更新：登録、最新版の確認、更新、キャッシュのやり直し
import { registerSW } from 'virtual:pwa-register'
import { APP_COMMIT } from '../version'

let registration: ServiceWorkerRegistration | undefined

export function setupPwa() {
  if (!('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      registration = reg
    },
  })
}

export type UpdateCheck =
  | { state: 'latest'; commit: string }
  | { state: 'available'; commit: string; builtAt: string }
  | { state: 'error'; message: string }

// 公開されている最新の版を、ネットワークから直接調べる（保存済みの古いデータは使わない）
export async function checkLatest(): Promise<UpdateCheck> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return { state: 'error', message: `最新の版を調べられませんでした（${res.status}）` }
    const j = (await res.json()) as { commit?: string; builtAt?: string }
    if (!j.commit) return { state: 'error', message: '最新の版の情報が読み取れませんでした' }
    return j.commit === APP_COMMIT ? { state: 'latest', commit: j.commit } : { state: 'available', commit: j.commit, builtAt: j.builtAt ?? '' }
  } catch {
    return { state: 'error', message: 'ネットにつながっていないようです。最新の版は、ネットにつながると確認できます' }
  }
}

// 更新する：新しい版を取りに行き、自動で切り替わらなければ、読み込み直す
export async function applyUpdate() {
  try {
    await registration?.update()
  } catch {
    // 更新の確認に失敗しても、読み込み直しは試す
  }
  setTimeout(() => location.reload(), 3000)
}

// うまくいかないとき：アプリの保存済みファイルを消して、読み込み直す（曲のデータは消えません）
export async function resetAppCache() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
    const keys = (await caches?.keys?.()) ?? []
    // AIのモデル（大きいファイル）は残す
    await Promise.all(keys.filter((k) => k !== 'ai-assets').map((k) => caches.delete(k)))
  } finally {
    location.reload()
  }
}
