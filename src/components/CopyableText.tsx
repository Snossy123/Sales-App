import { useState } from 'react'
import { Icon } from './Icon'

export function CopyableText({
  value,
  dir = 'ltr',
  className = '',
  label,
}: {
  value: string
  dir?: 'ltr' | 'rtl'
  className?: string
  label?: string
}) {
  const [copied, setCopied] = useState(false)
  const clean = value?.trim()
  if (!clean || clean === '—') {
    return <span className="text-on-surface-variant">—</span>
  }

  const handleCopy = () => {
    if (!navigator.clipboard) return
    void navigator.clipboard.writeText(clean).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <span dir={dir} className="tabular-nums">
        {clean}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        title={copied ? 'تم النسخ' : `نسخ ${label ?? clean}`}
        aria-label={copied ? 'تم النسخ' : `نسخ ${label ?? clean}`}
        className="inline-flex shrink-0 items-center rounded p-0.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Icon name={copied ? 'check' : 'content_copy'} size={13} />
      </button>
    </span>
  )
}
