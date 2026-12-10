import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: ReactNode
  /** One short line, in plain words, saying what the page is for. */
  description?: ReactNode
  /** The page's main button (or filter), on the right. */
  action?: ReactNode
}

/** The top of every page, so title, description and main button always sit the same way. */
export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-xl font-medium">{title}</h1>
        {description && <div className="max-w-2xl text-sm text-muted-foreground">{description}</div>}
      </div>
      {action}
    </div>
  )
}
