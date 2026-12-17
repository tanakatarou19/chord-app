import type { Song } from './types'

// 画面の確認用の仮データです（歌詞はこのアプリ用に作った例文で、実在の曲ではありません）
export const sampleSongs: Song[] = [
  {
    id: 'sample-1',
    title: 'サンプル曲（仮データ）',
    key: 'G',
    capo: 0,
    updatedAt: '2026-12-13T10:00:00+09:00',
    saveState: 'sample',
    audioFileName: null,
    lines: [
      { id: 'l1', kind: 'section', text: 'Verse 1' },
      { id: 'l2', kind: 'lyric', text: '朝の光が窓をなでて' },
      { id: 'l3', kind: 'lyric', text: '静かな街が目をさます' },
      { id: 'l4', kind: 'blank', text: '' },
      { id: 'l5', kind: 'section', text: 'Chorus' },
      { id: 'l6', kind: 'lyric', text: 'どこまでも歩いて行こう' },
      { id: 'l7', kind: 'lyric', text: 'この道の先に待つ景色へ' },
      { id: 'l8', kind: 'lyric', text: 'Sing along, 声を重ねて' },
    ],
    analysis: null,
    alignment: null,
    placements: [
      { id: 'p1', lineId: 'l2', offset: 0, chord: 'C' },
      { id: 'p2', lineId: 'l2', offset: 5, chord: 'D' },
      { id: 'p3', lineId: 'l3', offset: 0, chord: 'Em7' },
      { id: 'p4', lineId: 'l3', offset: 4, chord: 'G' },
      { id: 'p5', lineId: 'l6', offset: 0, chord: 'C' },
      { id: 'p6', lineId: 'l6', offset: 5, chord: 'B7' },
      { id: 'p7', lineId: 'l7', offset: 0, chord: 'Em7' },
      { id: 'p8', lineId: 'l7', offset: 6, chord: 'G' },
      { id: 'p9', lineId: 'l8', offset: 0, chord: 'C' },
      { id: 'p10', lineId: 'l8', offset: 12, chord: 'D' },
    ],
  },
  {
    id: 'sample-2',
    title: '空っぽの歌詞の例（仮データ）',
    key: null,
    capo: 2,
    updatedAt: '2026-12-10T21:30:00+09:00',
    saveState: 'sample',
    audioFileName: null,
    lines: [
      { id: 'l1', kind: 'section', text: 'Intro' },
      { id: 'l2', kind: 'lyric', text: '（歌詞はまだありません）' },
    ],
    analysis: null,
    alignment: null,
    placements: [],
  },
]
