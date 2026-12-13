import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import { createDraft } from '../data/songStore'
import { navigate } from '../router'

export default function NewSongPage() {
  const [title, setTitle] = useState('')
  const [audioFileName, setAudioFileName] = useState<string | null>(null)
  const [lyrics, setLyrics] = useState('')

  function onSelectAudio(e: React.ChangeEvent<HTMLInputElement>) {
    // ファイルの名前だけを控えます。音声そのものは、ここでは読み込みも保存もしません（再生はSTEP 2で対応）
    setAudioFileName(e.target.files?.[0]?.name ?? null)
  }

  function onOpenEditor() {
    const song = createDraft({ title, lyricsText: lyrics, audioFileName })
    navigate(`/song/${encodeURIComponent(song.id)}`)
  }

  return (
    <>
      <PageHeader title="新しい曲を作成" backHref="#/" />
      <main className="page-body">
        <p className="notice" style={{ marginBottom: 18 }}>
          STEP 1：入力欄の配置の確認用です。音声の再生と解析は、このあとのSTEPで対応します。
        </p>

        <label className="field">
          <span className="label">曲名</span>
          <input
            className="input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例：サンプル曲"
          />
        </label>

        <label className="field">
          <span className="label">音声ファイル（MP3 / WAV）</span>
          <input className="input" type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={onSelectAudio} />
          <span className="hint">
            音声ファイルは、この端末の中で使うだけで、アプリには保存されません。
            {audioFileName && `　選択中：${audioFileName}`}
          </span>
        </label>

        <label className="field">
          <span className="label">歌詞</span>
          <textarea
            className="input"
            rows={12}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            placeholder={'Sunoなどからコピーした歌詞を貼り付け\n例：\n[Verse 1]\n朝の光が窓をなでて'}
          />
          <span className="hint">[Verse 1] のような見出しの行は、見出しとして表示されます（本格的な自動分類はSTEP 4で対応）。</span>
        </label>

        <div className="stack">
          <button className="btn btn-primary" style={{ width: '100%' }} onClick={onOpenEditor}>
            編集画面を開く（画面の確認用）
          </button>
          <button className="btn" style={{ width: '100%' }} disabled title="STEP 3以降で対応">
            解析開始（まだ使えません）
          </button>
          <a className="btn" style={{ width: '100%' }} href="#/">
            キャンセル
          </a>
        </div>
      </main>
    </>
  )
}
