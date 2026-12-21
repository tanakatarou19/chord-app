import PageHeader from '../components/PageHeader'
import SaveBadge from '../components/SaveBadge'
import VersionInfo from '../components/VersionInfo'
import { useRef, useState } from 'react'
import { downloadText } from '../export/download'
import { ImportError, exportText, parseImport, safeFileName } from '../export/jsonExport'
import type { Song } from '../data/types'
import { deleteSong, getLoadInfo, hasSongId, importSongs, isStoreReady, lastSaveError, listSongs, updateSong, useSongStoreVersion } from '../data/songStore'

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
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ songs: Song[]; warnings: string[] } | null>(null)
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)

  function finishImport(songs: Song[], conflict: 'overwrite' | 'copy' | 'skip', warnings: string[]) {
    const r = importSongs(songs, conflict)
    const parts = [
      r.added && `${r.added}曲を追加`,
      r.overwritten && `${r.overwritten}曲を上書き`,
      r.copied && `${r.copied}曲を別の曲として追加`,
      r.skipped && `${r.skipped}曲は読み込まず`,
    ].filter(Boolean)
    setImportMsg({ ok: true, text: `読み込みました：${parts.join('、')}。${warnings.length ? ' 注意：' + warnings.join(' ') : ''}` })
    setPending(null)
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportMsg(null)
    setPending(null)
    try {
      const { songs, warnings } = parseImport(await file.text())
      if (songs.some((s) => hasSongId(s.id))) setPending({ songs, warnings })
      else finishImport(songs, 'copy', warnings)
    } catch (err) {
      const msg = err instanceof ImportError ? err.message : 'ファイルを読み込めませんでした'
      setImportMsg({ ok: false, text: `読み込めませんでした。${msg}。いまの曲のデータは、変わっていません。` })
    }
  }

  const savedSongs = songs.filter((s) => s.saveState !== 'sample')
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
          <button className="btn" onClick={() => fileRef.current?.click()}>
            JSONを読み込む
          </button>
          <button
            className="btn"
            disabled={savedSongs.length === 0}
            onClick={() => downloadText(`コード譜バックアップ-${new Date().toISOString().slice(0, 10)}.json`, exportText(savedSongs), 'application/json')}
          >
            全曲をまとめて書き出す
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={onPickFile} aria-label="JSONファイルを選ぶ" />
        </div>

        {importMsg && (
          <p className={importMsg.ok ? 'hint' : 'notice'} role="status">
            {importMsg.text}
          </p>
        )}
        {pending && (
          <div className="card stack" role="group" aria-label="同じ曲があります">
            <strong>同じIDの曲が、すでにあります</strong>
            <p className="hint">
              {pending.songs.filter((s) => hasSongId(s.id)).map((s) => `「${s.title}」`).join('、')}
              の扱いを選んでください。上書きすると、いまの内容は元に戻せません。
            </p>
            <div className="song-actions">
              <button className="btn btn-small btn-primary" onClick={() => finishImport(pending.songs, 'copy', pending.warnings)}>
                別の曲として追加する（おすすめ）
              </button>
              <button className="btn btn-small" onClick={() => finishImport(pending.songs, 'overwrite', pending.warnings)}>
                上書きする
              </button>
              <button className="btn btn-small" onClick={() => finishImport(pending.songs, 'skip', pending.warnings)}>
                同じIDの曲は読み込まない
              </button>
              <button className="btn btn-small" onClick={() => setPending(null)}>
                やめる
              </button>
            </div>
          </div>
        )}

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
              {song.saveState !== 'sample' && (
                <button
                  className="btn btn-small"
                  onClick={() => downloadText(`${safeFileName(song.title)}.json`, exportText([song]), 'application/json')}
                >
                  JSON書き出し
                </button>
              )}
            </div>
          </article>
        ))}

        <details className="card">
          <summary>この画面で、まだ使えない機能</summary>
          <p className="hint" style={{ marginTop: 8 }}>
            PDFの出力は、次に対応します。
          </p>
        </details>

        <VersionInfo />

        <p className="hint">
          開発用：<a href="#/lab">コード解析の実験ページ</a>
        </p>
      </main>
    </>
  )
}
