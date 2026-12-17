import { useState } from 'react'
import { loadAudio, validateAudioFile } from '../audio/audioSession'
import PageHeader from '../components/PageHeader'
import { createDraft } from '../data/songStore'
import { navigate } from '../router'

export default function NewSongPage() {
  const [title, setTitle] = useState('')
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [audioProblem, setAudioProblem] = useState<string | null>(null)
  const [lyrics, setLyrics] = useState('')

  function onSelectAudio(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null
    const problem = file ? validateAudioFile(file) : null
    setAudioProblem(problem)
    setAudioFile(file && !problem ? file : null)
  }

  function create(next: 'song' | 'analyze') {
    const song = createDraft({ title, lyricsText: lyrics, audioFileName: audioFile?.name ?? null })
    // 音声は、曲データには入れず、再生・解析用にメモリ上へ渡すだけ（保存はしません）
    if (audioFile) loadAudio(song.id, audioFile)
    navigate(`/${next}/${encodeURIComponent(song.id)}`)
  }

  return (
    <>
      <PageHeader title="新しい曲を作成" backHref="#/" />
      <main className="page-body">
        <p className="notice" style={{ marginBottom: 18 }}>
          STEP 3：音声の再生と、コードの自動解析まで使えます。曲データの保存は、このあとのSTEPで対応します。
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
            {audioFile && `　選択中：${audioFile.name}`}
          </span>
          {audioProblem && <span className="error-text">{audioProblem}</span>}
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
          <button className="btn" style={{ width: '100%' }} onClick={() => create('song')}>
            編集画面を開く（画面の確認用）
          </button>
          <button className="btn btn-primary" style={{ width: '100%' }} disabled={!audioFile} onClick={() => create('analyze')}>
            コード解析へ進む{audioFile ? '' : '（音声ファイルを選ぶと押せます）'}
          </button>
          <a className="btn" style={{ width: '100%' }} href="#/">
            キャンセル
          </a>
        </div>
      </main>
    </>
  )
}
