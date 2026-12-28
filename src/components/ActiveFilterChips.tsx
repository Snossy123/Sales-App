import { Icon } from './Icon'

export interface FilterChipItem {
  key: string
  label: string
  onRemove?: () => void
}

interface ActiveFilterChipsProps {
  /** Server-side total matching the full filtered set (e.g. "إجمالي الأجهزة: 263" or "64 عقد") */
  totalLabel: string
  totalValue: string | number
  /** Optional secondary total (e.g. row count when different from quantity total) */
  secondaryTotal?: string
  /** Optional explicit scope label (e.g. "الإدارة: الجيزة" / "كل الفروع") */
  scopeLabel?: string
  /** Optional definition note (e.g. "المركزي غير المتاح غير محسوب") */
  definitionLabel?: string
  chips?: FilterChipItem[]
  onClearAll?: () => void
}

export function ActiveFilterChips({
  totalLabel,
  totalValue,
  secondaryTotal,
  scopeLabel,
  definitionLabel,
  chips = [],
  onClearAll,
}: ActiveFilterChipsProps) {
  const hasRemovable = chips.some((c) => typeof c.onRemove === 'function')

  return (
    <div className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-sm sm:p-md">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <div className="flex flex-wrap items-center gap-sm">
          <span className="inline-flex items-baseline gap-1.5 rounded-lg bg-primary/10 px-sm py-1 text-sm font-bold text-primary">
            <span>{totalLabel}:</span>
            <span className="tabular-nums text-base">{totalValue}</span>
          </span>
          {secondaryTotal && (
            <span className="text-xs font-medium text-on-surface-variant">{secondaryTotal}</span>
          )}
          {scopeLabel && (
            <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 text-xs font-medium text-on-surface">
              <Icon name="filter_alt" size={14} className="text-on-surface-variant" />
              {scopeLabel}
            </span>
          )}
        </div>
        {definitionLabel && (
          <span className="text-xs text-on-surface-variant">{definitionLabel}</span>
        )}
      </div>

      {chips.length > 0 && (
        <div className="mt-sm flex flex-wrap items-center gap-1.5 border-t border-outline-variant/60 pt-sm">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/5 px-2.5 py-0.5 text-xs font-medium text-on-surface"
            >
              <span>{chip.label}</span>
              {chip.onRemove && (
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`إزالة فلتر ${chip.label}`}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-primary/15 hover:text-primary"
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </span>
          ))}
          {onClearAll && hasRemovable && (
            <button
              type="button"
              onClick={onClearAll}
              className="ms-1 text-xs font-semibold text-error hover:underline"
            >
              مسح الكل
            </button>
          )}
        </div>
      )}
    </div>
  )
}
