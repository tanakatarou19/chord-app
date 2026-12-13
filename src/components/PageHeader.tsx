import type { ReactNode } from 'react'

interface Props {
  title: string
  backHref?: string // 指定すると、左に「戻る」リンクを出す
  right?: ReactNode
}

export default function PageHeader({ title, backHref, right }: Props) {
  return (
    <header className="page-header">
      {backHref && (
        <a className="btn btn-small" href={backHref} aria-label="戻る">
          ← 戻る
        </a>
      )}
      <h1>{title}</h1>
      {right}
    </header>
  )
}
