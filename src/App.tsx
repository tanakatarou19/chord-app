import { Suspense, lazy } from 'react'
import AlignPage from './pages/AlignPage'
import AnalysisPage from './pages/AnalysisPage'
import EditorPage from './pages/EditorPage'
import NewSongPage from './pages/NewSongPage'
import PrintPage from './pages/PrintPage'
import SongListPage from './pages/SongListPage'
import { useHashPath } from './router'

// 実験ページ（AI解析）は重いので、開いたときだけ読み込む
const LabPage = lazy(() => import('./pages/LabPage'))

export default function App() {
  const path = useHashPath()
  if (path === '/new') return <NewSongPage />
  if (path.startsWith('/align/')) {
    return <AlignPage songId={decodeURIComponent(path.slice('/align/'.length))} />
  }
  if (path.startsWith('/analyze/')) {
    return <AnalysisPage songId={decodeURIComponent(path.slice('/analyze/'.length))} />
  }
  if (path.startsWith('/print/')) {
    return <PrintPage songId={decodeURIComponent(path.slice('/print/'.length))} />
  }
  if (path.startsWith('/song/')) {
    return <EditorPage songId={decodeURIComponent(path.slice('/song/'.length))} />
  }
  if (path === '/lab') {
    return (
      <Suspense fallback={<p style={{ padding: 16 }}>読み込み中…</p>}>
        <LabPage />
      </Suspense>
    )
  }
  return <SongListPage />
}
