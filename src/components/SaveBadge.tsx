import type { SaveState } from '../data/types'

export default function SaveBadge({ state }: { state: SaveState }) {
  if (state === 'sample') return <span className="badge">サンプル（仮データ）</span>
  if (state === 'saved') return <span className="badge badge-ok">✔ 保存済み（この端末）</span>
  if (state === 'error') return <span className="badge badge-warn">保存できませんでした</span>
  return <span className="badge badge-warn">保存中…</span>
}
