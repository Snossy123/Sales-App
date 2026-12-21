import type { ReactNode } from 'react'
import { getErrorMessage } from '../api/client'

interface AsyncStateProps {
  isLoading: boolean
  isError: boolean
  error: unknown
  loadingFallback?: ReactNode
  children: ReactNode
}

function DefaultSkeleton() {
  return (
    <div
      className="space-y-sm rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-md"
      role="status"
      aria-live="polite"
      aria-label="جاري التحميل"
    >
      <div className="h-5 w-44 rounded bg-surface-container-high motion-safe:animate-pulse" />
      <div className="space-y-xs">
        <div className="h-10 w-full rounded bg-surface-container motion-safe:animate-pulse" />
        <div className="h-10 w-full rounded bg-surface-container-low motion-safe:animate-pulse" />
        <div className="h-10 w-full rounded bg-surface-container motion-safe:animate-pulse" />
        <div className="h-10 w-5/6 rounded bg-surface-container-low motion-safe:animate-pulse" />
      </div>
    </div>
  )
}

export function AsyncState({ isLoading, isError, error, loadingFallback, children }: AsyncStateProps) {
  if (isLoading) {
    return <>{loadingFallback ?? <DefaultSkeleton />}</>
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-error/30 bg-error-container/30 p-md text-error">
        {getErrorMessage(error)}
      </div>
    )
  }

  return <>{children}</>
}
