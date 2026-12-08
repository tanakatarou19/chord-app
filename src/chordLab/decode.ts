// 音声ファイルを読み込み、解析しやすい形（モノラル・低いサンプリング）に変換する（ブラウザ専用）
// 音声ファイル本体は、解析に必要な間だけメモリ上で扱い、どこにも保存しない

export interface DecodedAudio {
  samples: Float32Array
  sampleRate: number
  durationSec: number
}

export async function decodeToMono(file: File, targetRate = 22050): Promise<DecodedAudio> {
  const data = await file.arrayBuffer()
  const ctx = new AudioContext({ sampleRate: targetRate })
  try {
    const audio = await ctx.decodeAudioData(data)
    const length = audio.length
    const mono = new Float32Array(length)
    const channels = audio.numberOfChannels
    for (let c = 0; c < channels; c++) {
      const ch = audio.getChannelData(c)
      for (let i = 0; i < length; i++) mono[i] += ch[i] / channels
    }
    return { samples: mono, sampleRate: audio.sampleRate, durationSec: audio.duration }
  } finally {
    await ctx.close()
  }
}
