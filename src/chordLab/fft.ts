// ---------- FFT（音を周波数ごとの強さに分解する計算）----------
export function createFft(n: number) {
  const levels = Math.round(Math.log2(n))
  if (1 << levels !== n) throw new Error('FFTのサイズは2のべき乗にしてください')
  const cosT = new Float64Array(n / 2)
  const sinT = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i++) {
    cosT[i] = Math.cos((2 * Math.PI * i) / n)
    sinT[i] = Math.sin((2 * Math.PI * i) / n)
  }
  const rev = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    let x = i
    let r = 0
    for (let b = 0; b < levels; b++) {
      r = (r << 1) | (x & 1)
      x >>= 1
    }
    rev[i] = r
  }
  return (re: Float64Array, im: Float64Array) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i]
      if (j > i) {
        let t = re[i]
        re[i] = re[j]
        re[j] = t
        t = im[i]
        im[i] = im[j]
        im[j] = t
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1
      const step = n / size
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half
          const tre = re[l] * cosT[k] + im[l] * sinT[k]
          const tim = -re[l] * sinT[k] + im[l] * cosT[k]
          re[l] = re[j] - tre
          im[l] = im[j] - tim
          re[j] += tre
          im[j] += tim
        }
      }
    }
  }
}

