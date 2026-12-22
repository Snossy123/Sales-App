import type { HelpLocale } from '../../help/types'

export interface ContextualHelpButtonProps {
  open: boolean
  locale: HelpLocale
  pathname: string
  onToggle: () => void
  buttonRef?: React.RefObject<HTMLButtonElement | null>
}

export function ContextualHelpButton({
  open,
  locale,
  pathname,
  onToggle,
  buttonRef,
}: ContextualHelpButtonProps) {
  const isArabic = locale === 'ar'
  const isMessagesRoute = /^\/messages\/?$/.test(pathname)
  const label = isArabic
    ? open
      ? 'إغلاق مساعدة الصفحة'
      : 'مساعدة الصفحة الحالية'
    : open
      ? 'Close page help'
      : 'Help for this page'

  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid="contextual-help-trigger"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={open}
      aria-controls="contextual-help-drawer"
      title={label}
      className={`fixed end-4 z-[80] flex h-11 w-11 items-center justify-center rounded-full border border-primary/25 bg-primary text-lg font-black text-on-primary shadow-lg transition hover:bg-primary/90 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-primary/40 focus:ring-offset-2 motion-reduce:transition-none print:hidden ${
        isMessagesRoute ? 'bottom-36 md:bottom-20' : 'bottom-[5.25rem] md:bottom-5'
      }`}
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <span aria-hidden>{open ? '×' : isArabic ? '؟' : '?'}</span>
    </button>
  )
}
