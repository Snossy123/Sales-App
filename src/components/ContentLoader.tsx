import { useLoadingStore } from '../stores/loadingStore'
import { LogoLoader } from './LogoLoader'
import './ContentLoader.css'

/**
 * Centered, transparent loading overlay for the main content area.
 * Must be placed inside a `position: relative` content wrapper so it
 * never covers the sidebar or top navigation bar.
 */
export function ContentLoader() {
  const isLoading = useLoadingStore((s) => s.isLoading)

  if (!isLoading) {
    return null
  }

  return (
    <div
      className="content-loader-overlay"
      role="status"
      aria-live="polite"
      aria-label="جاري التحميل"
    >
      <LogoLoader />
    </div>
  )
}
