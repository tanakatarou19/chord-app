// 出力パネル：TXT・Markdown・JSON を、ファイルとして保存する
import { useState } from 'react'
import { downloadText } from '../export/download'
import { exportText, safeFileName } from '../export/jsonExport'
import { toMarkdown, toText, type ExportBasis } from '../export/textExport'
import { useChordBasis, useChordDisplayMode } from '../settings/displaySettings'
import type { Song } from '../data/types'

export default function ExportPanel({ song }: { song: Song }) {
  const mode = useChordDisplayMode()
  const sheetBasis = useChordBasis()
  const [basis, setBasis] = useState<ExportBasis | null>(null)
  const chosen: ExportBasis = basis ?? sheetBasis
  const name = safeFileName(song.title)
  const hasPlacements = song.placements.length > 0

  return (
    <div className="card stack">
      <h2 style={{ fontSize: '1rem' }}>書き出し</h2>
      <label className="kc-select" style={{ flexWrap: 'wrap' }}>
        TXT・Markdownのコード：
        <select value={chosen} onChange={(e) => setBasis(e.target.value as ExportBasis)}>
          <option value="shape">押さえる形（カポ基準）</option>
          <option value="sound">鳴るコード</option>
          <option value="original">元のコード</option>
        </select>
      </label>
      <p className="hint">コード名の表記（詳細／かんたん）は、画面の設定に合わせます。</p>
      {!hasPlacements && <p className="hint">コードがまだ置かれていないので、歌詞だけが出力されます。</p>}
      <div className="toolbar">
        <button className="btn btn-small" onClick={() => downloadText(`${name}.txt`, toText(song, { basis: chosen, mode }), 'text/plain')}>
          TXT
        </button>
        <button className="btn btn-small" onClick={() => downloadText(`${name}.md`, toMarkdown(song, { basis: chosen, mode }), 'text/markdown')}>
          Markdown
        </button>
        <button className="btn btn-small" onClick={() => downloadText(`${name}.json`, exportText([song]), 'application/json')}>
          JSON（バックアップ）
        </button>
      </div>
      <div className="toolbar">
        <a className="btn btn-small btn-primary" href={`#/print/${encodeURIComponent(song.id)}`}>
          PDF（印刷用の画面を開く）
        </a>
      </div>
      <p className="hint">PDFは、印刷用の画面で「PDFとして保存」を選んで作ります。</p>
      <p className="hint">JSONには、音声ファイルは入りません（音声のファイル名だけが入ります）。別の端末で読み込んだら、音声ファイルをもう一度選んでください。</p>
    </div>
  )
}
