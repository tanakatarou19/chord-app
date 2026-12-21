// ギターのコードダイアグラム（押さえ方の図）。縦線が弦（左が6弦、右が1弦）、横線がフレット
import type { Voicing } from '../chords/fingerings'

const W = 120
const H = 140
const LEFT = 22
const RIGHT = 12
const TOP = 30
const FRETS = 5
const STRING_GAP = (W - LEFT - RIGHT) / 5
const FRET_GAP = (H - TOP - 12) / FRETS

export default function ChordDiagram({ voicing, name, size = 120 }: { voicing: Voicing; name: string; size?: number }) {
  const sx = (i: number) => LEFT + i * STRING_GAP
  const fy = (n: number) => TOP + n * FRET_GAP // n=0 が一番上の線
  const base = voicing.baseFret
  const dots = voicing.frets
    .map((f, i) => ({ f, i, finger: voicing.fingers[i] }))
    .filter((d) => d.f > 0 && !(voicing.barre && d.f === voicing.barre.fret && d.i >= voicing.barre.from && d.i <= voicing.barre.to))
  const desc = voicing.frets
    .map((f, i) => `${6 - i}弦${f < 0 ? '×' : f === 0 ? '開放' : f + 'フレット'}`)
    .join('、')
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={size}
      height={(size * H) / W}
      role="img"
      aria-label={`${name}の押さえ方。${desc}`}
      className="chord-diagram"
    >
      {/* ナット（一番上の太い線）。ずらした位置のときは細い線にして、フレット番号を書く */}
      <line x1={sx(0)} x2={sx(5)} y1={fy(0)} y2={fy(0)} stroke="currentColor" strokeWidth={base === 1 ? 4 : 1} />
      {Array.from({ length: FRETS }, (_, n) => (
        <line key={n} x1={sx(0)} x2={sx(5)} y1={fy(n + 1)} y2={fy(n + 1)} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={i} x1={sx(i)} x2={sx(i)} y1={fy(0)} y2={fy(FRETS)} stroke="currentColor" strokeWidth={1} opacity={0.7} />
      ))}
      {base > 1 && (
        <text x={4} y={fy(0) + FRET_GAP * 0.65} fontSize={11} fill="currentColor">
          {base}
        </text>
      )}
      {/* 弾かない（×）／開放弦（○） */}
      {voicing.frets.map((f, i) =>
        f < 0 ? (
          <text key={i} x={sx(i)} y={TOP - 8} fontSize={12} textAnchor="middle" fill="currentColor">
            ×
          </text>
        ) : f === 0 ? (
          <circle key={i} cx={sx(i)} cy={TOP - 11} r={4} fill="none" stroke="currentColor" strokeWidth={1.2} />
        ) : null,
      )}
      {/* セーハ（人差し指で複数の弦をまとめて押さえる） */}
      {voicing.barre && (
        <rect
          x={sx(voicing.barre.from) - 6}
          y={fy(voicing.barre.fret - base) + FRET_GAP * 0.5 - 6}
          width={sx(voicing.barre.to) - sx(voicing.barre.from) + 12}
          height={12}
          rx={6}
          className="diagram-dot"
        />
      )}
      {dots.map((d) => (
        <g key={d.i}>
          <circle cx={sx(d.i)} cy={fy(d.f - base) + FRET_GAP * 0.5} r={6.5} className="diagram-dot" />
          {d.finger > 0 && (
            <text x={sx(d.i)} y={fy(d.f - base) + FRET_GAP * 0.5 + 3.5} fontSize={9} textAnchor="middle" className="diagram-finger">
              {d.finger}
            </text>
          )}
        </g>
      ))}
      {voicing.barre && voicing.fingers[voicing.barre.from] > 0 && (
        <text x={sx(voicing.barre.from)} y={fy(voicing.barre.fret - base) + FRET_GAP * 0.5 + 3.5} fontSize={9} textAnchor="middle" className="diagram-finger">
          1
        </text>
      )}
    </svg>
  )
}
