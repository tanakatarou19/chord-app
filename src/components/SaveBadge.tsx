import type { SaveState } from '../data/types'

export default function SaveBadge({ state }: { state: SaveState }) {
  if (state === 'sample') return <span className="badge">サンプル（仮データ）</span>
  return <span className="badge badge-warn">未保存（保存はSTEP 9で対応）</span>
}
