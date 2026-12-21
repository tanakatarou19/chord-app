import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { flushSaves, initStore } from './data/songStore'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 端末に保存した曲を読み込む。画面を閉じる・切り替えるときは、予約中の保存をすぐ実行する
void initStore()
window.addEventListener('pagehide', flushSaves)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSaves()
})
