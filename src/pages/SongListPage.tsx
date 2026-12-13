import PageHeader from '../components/PageHeader'
import SaveBadge from '../components/SaveBadge'
import { listSongs } from '../data/songStore'

function formatDate(iso: string) {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

export default function SongListPage() {
  const songs = listSongs()
  return (
    <>
      <PageHeader title="コード譜アプリ" />
      <main className="page-body stack">
        <p className="notice">
          STEP 1：画面の骨組みの確認用です。曲の保存はまだできません（新しく作った曲は、ページを読み込み直すと消えます）。
        </p>

        <div className="song-actions">
          <a className="btn btn-primary" href="#/new">
            ＋ 新しい曲を作成
          </a>
          <button className="btn" disabled title="STEP 9で対応">
            JSONを読み込む
          </button>
        </div>

        {songs.map((song) => (
          <article className="card" key={song.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.1rem' }}>{song.title}</h2>
              <SaveBadge state={song.saveState} />
            </div>
            <div className="song-meta">
              <span>キー：{song.key ?? '未設定'}</span>
              <span>カポ：{song.capo === 0 ? 'なし' : `${song.capo}フレット`}</span>
              <span>最終編集：{formatDate(song.updatedAt)}</span>
            </div>
            <div className="song-actions">
              <a className="btn btn-primary btn-small" href={`#/song/${encodeURIComponent(song.id)}`}>
                開く
              </a>
              <button className="btn btn-small" disabled title="STEP 9で対応">
                名前を変更
              </button>
              <button className="btn btn-small" disabled title="STEP 9で対応">
                削除
              </button>
              <button className="btn btn-small" disabled title="STEP 9で対応">
                JSON書き出し
              </button>
            </div>
          </article>
        ))}

        <details className="card">
          <summary>この画面で、まだ使えない機能</summary>
          <p className="hint" style={{ marginTop: 8 }}>
            曲の保存・名前変更・削除・JSONの書き出しと読み込みは、STEP 9で対応します。
          </p>
        </details>

        <p className="hint">
          開発用：<a href="#/lab">コード解析の実験ページ</a>
        </p>
      </main>
    </>
  )
}
