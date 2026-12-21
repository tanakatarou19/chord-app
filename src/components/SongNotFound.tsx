import PageHeader from './PageHeader'
import { getLoadInfo, isStoreReady, useSongStoreVersion } from '../data/songStore'

// 曲が見つからないときの画面。保存データを読み込み中なら、その旨を出す
export default function SongNotFound() {
  useSongStoreVersion()
  const loading = !isStoreReady()
  const info = getLoadInfo()
  return (
    <>
      <PageHeader title={loading ? '読み込み中…' : '曲が見つかりません'} backHref="#/" />
      <main className="page-body stack">
        {loading ? (
          <p>この端末に保存した曲を読み込んでいます。</p>
        ) : (
          <>
            <p>この曲のデータが見つかりません。削除した曲か、別の端末で作った曲のリンクかもしれません。</p>
            {info.error && <p className="notice">保存データを読み込めませんでした：{info.error}</p>}
            <a className="btn btn-primary" href="#/">
              曲一覧へ戻る
            </a>
          </>
        )}
      </main>
    </>
  )
}
