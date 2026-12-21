import PageHeader from '../components/PageHeader'
import SaveBadge from '../components/SaveBadge'
import { useState } from 'react'
import { deleteSong, getLoadInfo, isStoreReady, lastSaveError, listSongs, updateSong, useSongStoreVersion } from '../data/songStore'

function formatDate(iso: string) {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

export default function SongListPage() {
  useSongStoreVersion()
  const songs = listSongs()
  const info = getLoadInfo()
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null)
  return (
    <>
      <PageHeader title="コード譜アプリ" />
      <main className="page-body stack">
        {!isStoreReady() && <p className="hint">この端末に保存した曲を読み込んでいます…</p>}
        {info.error && <p className="notice">保存データを読み込めませんでした：{info.error}。このままでも使えますが、変更は保存されない可能性があります。</p>}
        {info.skipped > 0 && <p className="notice">読み込めない保存データが {info.skipped} 件ありました（壊れているか、新しい版のアプリで作られたものです）。残っているデータは、そのままです。</p>}
        {lastSaveError && <p className="notice">保存に失敗しました：{lastSaveError}。端末の空き容量を確認してください。</p>}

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
              {renaming?.id === song.id ? (
                <form
                  style={{ display: 'flex', gap: 6, flex: 1 }}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const t = renaming.text.trim()
                    if (t) updateSong(song.id, { title: t })
                    setRenaming(null)
                  }}
                >
                  <input
                    autoFocus
                    value={renaming.text}
                    onChange={(e) => setRenaming({ id: song.id, text: e.target.value })}
                    aria-label="曲名"
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <button className="btn btn-small btn-primary" type="submit">
                    決定
                  </button>
                  <button className="btn btn-small" type="button" onClick={() => setRenaming(null)}>
                    やめる
                  </button>
                </form>
              ) : (
                <h2 style={{ fontSize: '1.1rem' }}>{song.title}</h2>
              )}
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
              {song.saveState !== 'sample' && (
                <>
                  <button className="btn btn-small" onClick={() => setRenaming({ id: song.id, text: song.title })}>
                    名前を変更
                  </button>
                  <button
                    className="btn btn-small"
                    onClick={() => {
                      if (window.confirm(`「${song.title}」を削除します。この端末に保存したデータが消え、元に戻せません。よろしいですか？`)) void deleteSong(song.id)
                    }}
                  >
                    削除
                  </button>
                </>
              )}
              <button className="btn btn-small" disabled title="STEP 9で対応">
                JSON書き出し
              </button>
            </div>
          </article>
        ))}

        <details className="card">
          <summary>この画面で、まだ使えない機能</summary>
          <p className="hint" style={{ marginTop: 8 }}>
            JSONの書き出しと読み込み、PDF・TXT・Markdownの出力は、STEP 9の続きで対応します。
          </p>
        </details>

        <p className="hint">
          開発用：<a href="#/lab">コード解析の実験ページ</a>
        </p>
      </main>
    </>
  )
}
