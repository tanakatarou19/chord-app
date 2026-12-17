import { setChordDisplayMode, useChordDisplayMode } from '../settings/displaySettings'

// コード名の表記の切り替え：A＝AIの表記のまま（Em7など）／B＝かんたん表記（Em7→Em など）
export default function ChordModeSwitch() {
  const mode = useChordDisplayMode()
  return (
    <div className="mode-switch" role="group" aria-label="コード名の表記">
      <span className="mode-label">コード表記</span>
      <button
        className={`btn btn-small${mode === 'detailed' ? ' btn-primary' : ''}`}
        aria-pressed={mode === 'detailed'}
        onClick={() => setChordDisplayMode('detailed')}
      >
        A：詳細（Em7）
      </button>
      <button
        className={`btn btn-small${mode === 'simple' ? ' btn-primary' : ''}`}
        aria-pressed={mode === 'simple'}
        onClick={() => setChordDisplayMode('simple')}
      >
        B：かんたん（Em）
      </button>
    </div>
  )
}
