// 端末への保存（IndexedDB）
//
// 保存するのは曲のデータ（歌詞・コード・配置・時間情報・設定）だけです。
// 音声ファイル本体は、保存しません（曲データには、音声ファイルの名前だけを持ちます）。

import type { Song } from './types'

export const DB_NAME = 'chord-app'
export const DB_VERSION = 1
const STORE = 'songs'
export const SCHEMA_VERSION = 1

interface StoredRecord {
  schemaVersion: number
  id: string
  savedAt: string
  song: Omit<Song, 'saveState'>
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('このブラウザでは、端末への保存（IndexedDB）が使えません'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('保存先を開けませんでした'))
    req.onblocked = () => reject(new Error('保存先が別の画面で使われていて、開けませんでした'))
  })
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const req = run(t.objectStore(STORE))
        t.oncomplete = () => {
          db.close()
          resolve(req ? req.result : undefined)
        }
        t.onerror = () => {
          db.close()
          reject(t.error ?? new Error('保存に失敗しました'))
        }
        t.onabort = () => {
          db.close()
          reject(t.error ?? new Error('保存が中止されました（容量が足りない可能性があります）'))
        }
      }),
  )
}

// 保存用に、画面だけで使う項目（saveState）を外し、音声ファイルなどが紛れ込まない形にそろえる
export function toRecord(song: Song): StoredRecord {
  const { saveState: _s, ...rest } = song
  void _s
  return { schemaVersion: SCHEMA_VERSION, id: song.id, savedAt: new Date().toISOString(), song: JSON.parse(JSON.stringify(rest)) }
}

export async function saveSong(song: Song): Promise<void> {
  const rec = toRecord(song)
  await tx('readwrite', (s) => s.put(rec))
}

export async function deleteStoredSong(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id))
}

// 読み込んだ記録が、最低限の形になっているか確かめる（壊れた記録でアプリが動かなくならないように）
export function validateSong(x: unknown): Song | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  if (typeof o.id !== 'string' || typeof o.title !== 'string') return null
  if (!Array.isArray(o.lines) || !Array.isArray(o.placements)) return null
  return {
    id: o.id,
    title: o.title,
    key: typeof o.key === 'string' ? o.key : null,
    capo: typeof o.capo === 'number' ? o.capo : 0,
    transpose: typeof o.transpose === 'number' ? o.transpose : 0,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : new Date().toISOString(),
    saveState: 'saved',
    audioFileName: typeof o.audioFileName === 'string' ? o.audioFileName : null,
    lines: o.lines as Song['lines'],
    placements: o.placements as Song['placements'],
    analysis: (o.analysis as Song['analysis']) ?? null,
    alignment: (o.alignment as Song['alignment']) ?? null,
    fingerings: (o.fingerings as Song['fingerings']) ?? {},
  }
}

export async function loadAllSongs(): Promise<{ songs: Song[]; skipped: number }> {
  const all = ((await tx<StoredRecord[]>('readonly', (s) => s.getAll())) ?? []) as StoredRecord[]
  const songs: Song[] = []
  let skipped = 0
  for (const rec of all) {
    // 新しい形式（このアプリより新しいバージョン）の記録は、読まずに残す
    if (!rec || typeof rec.schemaVersion !== 'number' || rec.schemaVersion > SCHEMA_VERSION) {
      skipped += 1
      continue
    }
    const song = validateSong(rec.song)
    if (song) songs.push(song)
    else skipped += 1
  }
  return { songs, skipped }
}

// ブラウザが、容量不足のときに勝手に消さないよう、お願いする（拒否されても動きます）
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
