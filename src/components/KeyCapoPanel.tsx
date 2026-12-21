// キー変更・移調・カポの設定パネル。曲のコード（元のコード）は書き換えず、表示のときだけ変える
import { useMemo } from 'react'
import { voicingsFor } from '../chords/fingerings'
import {
  MAX_CAPO,
  capoSuggestions,
  normalizeTranspose,
  parseKey,
  semitonesBetweenKeys,
  shiftKey,
  soundKey,
  type ChordBasis,
} from '../chords/transpose'
import { setPlaySettings } from '../data/songStore'
import { setChordBasis } from '../settings/displaySettings'
import type { Song } from '../data/types'

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

export default function KeyCapoPanel({
  song,
  basis,
  usedChords,
  editing,
}: {
  song: Song
  basis: ChordBasis
  usedChords: { chord: string; weight: number }[]
  editing: boolean
}) {
  const transpose = song.transpose ?? 0
  const capo = song.capo
  const key = song.key
  const parsed = parseKey(key)
  const nowKey = soundKey({ key, transpose, capo })

  const suggestions = useMemo(
    () => (usedChords.length ? capoSuggestions(usedChords, { key, transpose }, (c) => voicingsFor(c).voicings[0]?.kind === 'open').slice(0, 3) : []),
    [usedChords, key, transpose],
  )

  const setT = (n: number) => setPlaySettings(song.id, { transpose: normalizeTranspose(n) })
  const setC = (n: number) => setPlaySettings(song.id, { capo: Math.max(0, Math.min(MAX_CAPO, n)) })

  return (
    <div className="card key-capo stack" style={{ marginBottom: 8 }}>
      <h2 style={{ fontSize: '1rem' }}>キー・移調・カポ</h2>
      <p className="hint">
        曲のコード（元のコード）は、書き換えません。ここの設定で、表示するコード名だけが変わります。いつでも「そのまま」に戻せます。
        {editing && ' いまは編集中なので、歌詞の上は元のコードで表示しています。'}
      </p>

      <div className="kc-row">
        <span className="kc-label">元のキー</span>
        <strong>{key ?? '未設定'}</strong>
        {!key && <span className="hint">（コード解析をすると、推定されます）</span>}
      </div>

      <div className="kc-row">
        <span className="kc-label">移調</span>
        <button className="btn btn-small" onClick={() => setT(transpose - 1)} aria-label="半音下げる">
          −
        </button>
        <strong className="kc-value">{transpose > 0 ? `+${transpose}` : transpose}</strong>
        <button className="btn btn-small" onClick={() => setT(transpose + 1)} aria-label="半音上げる">
          ＋
        </button>
        <span className="hint">半音</span>
        {parsed && (
          <label className="kc-select">
            演奏するキー
            <select
              value={nowKey ?? ''}
              onChange={(e) => {
                const d = semitonesBetweenKeys(key, e.target.value + (parsed.minor ? 'm' : ''))
                if (d !== null) setT(d)
              }}
            >
              {ROOTS.map((r) => {
                const full = r + (parsed.minor ? 'm' : '')
                return (
                  <option key={r} value={shiftKey(full, 0) ?? full}>
                    {full}
                  </option>
                )
              })}
              {nowKey && !ROOTS.includes(nowKey.replace(/m$/, '')) && <option value={nowKey}>{nowKey}</option>}
            </select>
          </label>
        )}
      </div>
      {parsed && transpose !== 0 && (
        <p className="hint">
          {key} → <strong>{nowKey}</strong>（{transpose > 0 ? '+' : ''}
          {transpose}半音）
        </p>
      )}

      <div className="kc-row">
        <span className="kc-label">カポ</span>
        <button className="btn btn-small" onClick={() => setC(capo - 1)} disabled={capo <= 0} aria-label="カポを1つ下げる">
          −
        </button>
        <strong className="kc-value">{capo === 0 ? 'なし' : `${capo}フレット`}</strong>
        <button className="btn btn-small" onClick={() => setC(capo + 1)} disabled={capo >= MAX_CAPO} aria-label="カポを1つ上げる">
          ＋
        </button>
      </div>
      {suggestions.length > 0 && (
        <div className="kc-row">
          <span className="kc-label">おすすめ</span>
          {suggestions.map((s) => (
            <button key={s.capo} className={`btn btn-small${s.capo === capo ? ' btn-primary' : ''}`} onClick={() => setC(s.capo)}>
              {s.capo === 0 ? 'カポなし' : `カポ${s.capo}`}（オープン {s.open}/{s.total}）
            </button>
          ))}
        </div>
      )}
      {suggestions.length > 0 && <p className="hint">「オープン」は、セーハ（人差し指で全部の弦を押さえる）なしで弾ける基本の形のコードの数です。</p>}

      <div className="kc-row" role="group" aria-label="歌詞の上に出すコード">
        <span className="kc-label">歌詞の上</span>
        <button className={`btn btn-small${basis === 'shape' ? ' btn-primary' : ''}`} aria-pressed={basis === 'shape'} onClick={() => setChordBasis('shape')}>
          押さえる形
        </button>
        <button className={`btn btn-small${basis === 'sound' ? ' btn-primary' : ''}`} aria-pressed={basis === 'sound'} onClick={() => setChordBasis('sound')}>
          鳴るコード
        </button>
      </div>
      <p className="hint">
        「押さえる形」＝カポをつけたときに、実際に指で作る形。「鳴るコード」＝耳に聞こえるコード（カポの分は上がります）。カポがないときは、どちらも同じです。
      </p>

      {(transpose !== 0 || capo !== 0) && (
        <button
          className="btn btn-small"
          onClick={() => setPlaySettings(song.id, { transpose: 0, capo: 0 })}
        >
          移調とカポを、そのままに戻す
        </button>
      )}
    </div>
  )
}
