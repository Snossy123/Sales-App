import { useEffect, useRef, useState, type ReactNode } from 'react'

interface HrmScrollTableProps {
  /** Ref forwarded to the vertical/horizontal scrollable table container (for IntersectionObserver) */
  scrollRef?: React.RefObject<HTMLDivElement | null>
  /** Footer slot (e.g. count, loading next page, retry) */
  footer?: ReactNode
  /** Minimum width of the inner table so columns never squish */
  minWidthClass?: string
  /** Optional wrapper height override when embedded inside a scrollable page */
  containerClassName?: string
  children: ReactNode
}

/**
 * Polished RTL scrollable table shell:
 * - Bounded vertical scroll inside tbody with visible scrollbar
 * - Sticky thead + sticky start/end columns (styled on th/td)
 * - Always-visible bottom horizontal scrollbar synchronized with table container
 */
export function HrmScrollTable({
  scrollRef,
  footer,
  minWidthClass = 'min-w-[1080px]',
  containerClassName = 'min-h-0 flex-1',
  children,
}: HrmScrollTableProps) {
  const internalRef = useRef<HTMLDivElement>(null)
  const activeScrollRef = scrollRef ?? internalRef
  const topTrackRef = useRef<HTMLDivElement>(null)
  const syncingRef = useRef(false)
  const [contentWidth, setContentWidth] = useState(0)
  const [clientWidth, setClientWidth] = useState(0)

  useEffect(() => {
    const el = activeScrollRef.current
    if (!el) return

    const measure = () => {
      setContentWidth(el.scrollWidth)
      setClientWidth(el.clientWidth)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    const tableEl = el.querySelector('table')
    if (tableEl) observer.observe(tableEl)

    return () => observer.disconnect()
  }, [activeScrollRef, children])

  useEffect(() => {
    const main = activeScrollRef.current
    const bar = topTrackRef.current
    if (!main || !bar) return

    const syncFromMain = () => {
      if (syncingRef.current) return
      syncingRef.current = true
      bar.scrollLeft = main.scrollLeft
      requestAnimationFrame(() => {
        syncingRef.current = false
      })
    }

    const syncFromBar = () => {
      if (syncingRef.current) return
      syncingRef.current = true
      main.scrollLeft = bar.scrollLeft
      requestAnimationFrame(() => {
        syncingRef.current = false
      })
    }

    main.addEventListener('scroll', syncFromMain, { passive: true })
    bar.addEventListener('scroll', syncFromBar, { passive: true })
    return () => {
      main.removeEventListener('scroll', syncFromMain)
      bar.removeEventListener('scroll', syncFromBar)
    }
  }, [activeScrollRef, contentWidth, clientWidth])

  const hasOverflowX = contentWidth > clientWidth + 2

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm ${containerClassName}`}
      dir="rtl"
    >
      <div
        ref={activeScrollRef}
        className="min-h-0 flex-1 overflow-auto [scrollbar-width:thin]"
      >
        <div className={minWidthClass}>
          {children}
        </div>
      </div>

      {/* Synced always-visible bottom horizontal scrollbar */}
      {hasOverflowX && (
        <div
          ref={topTrackRef}
          aria-label="شريط تمرير أفقي للجدول"
          className="h-3.5 shrink-0 overflow-x-auto overflow-y-hidden border-t border-outline-variant/60 bg-surface-container-low/70 [scrollbar-width:auto]"
        >
          <div style={{ width: `${contentWidth}px`, height: '1px' }} />
        </div>
      )}

      {footer && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs text-on-surface-variant">
          {footer}
        </div>
      )}
    </div>
  )
}
