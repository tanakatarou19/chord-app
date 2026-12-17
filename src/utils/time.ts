// 秒を「m:ss」の形にする（例: 83.4 → "1:23"）
export function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const total = Math.floor(sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

// 秒を「m:ss.s」の形にする（例: 83.46 → "1:23.4"）
export function formatClockTenths(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.0'
  const tenths = Math.floor(sec * 10)
  const total = Math.floor(tenths / 10)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}.${tenths % 10}`
}
