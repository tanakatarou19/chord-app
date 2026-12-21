import { useState } from 'react'
import { applyUpdate, checkLatest, resetAppCache, type UpdateCheck } from '../pwa/updater'
import { versionLabel } from '../version'

// アプリの版の表示と、最新版の確認
export default function VersionInfo() {
  const [result, setResult] = useState<UpdateCheck | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <details className="card version-info">
      <summary>アプリの版：{versionLabel()}</summary>
      <div className="stack" style={{ marginTop: 10 }}>
        <p className="hint">
          公開のたびに、「版」の英数字と作成日時が変わります。新しい機能が出ないときは、ここで最新かどうかを確認できます。
        </p>
        <div className="song-actions">
          <button
            className="btn btn-small"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setResult(await checkLatest())
              setBusy(false)
            }}
          >
            {busy ? '確認中…' : '最新の版か確認する'}
          </button>
        </div>
        {result?.state === 'latest' && <p className="hint">✔ 最新の版です（{result.commit}）。</p>}
        {result?.state === 'available' && (
          <>
            <p className="notice">新しい版があります（{result.commit}）。いまの版は古いままです。</p>
            <button className="btn btn-small btn-primary" onClick={() => void applyUpdate()}>
              新しい版に更新する
            </button>
          </>
        )}
        {result?.state === 'error' && <p className="notice">{result.message}</p>}
        <details>
          <summary className="hint">更新してもうまくいかないとき</summary>
          <p className="hint" style={{ margin: '8px 0' }}>
            アプリの保存済みファイルを消して、読み込み直します。曲のデータは、消えません。ネットにつながっている場所で行ってください。
          </p>
          <button className="btn btn-small" onClick={() => void resetAppCache()}>
            アプリのキャッシュを消して読み込み直す
          </button>
        </details>
      </div>
    </details>
  )
}
