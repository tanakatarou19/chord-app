// アプリの版の表示用。段階（STEP）は、機能を足したときに手で変える。版の目印（commit）と作成日時は、公開のたびに自動で変わる
export const APP_STAGE = 'STEP 11'
export const APP_COMMIT: string = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : 'dev'
export const APP_BUILT_AT: string = typeof __APP_BUILT_AT__ === 'string' ? __APP_BUILT_AT__ : ''

export function formatBuiltAt(iso: string): string {
  if (!iso) return '不明'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '不明'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function versionLabel(): string {
  return `${APP_STAGE}・版 ${APP_COMMIT}・${formatBuiltAt(APP_BUILT_AT)}作成`
}
