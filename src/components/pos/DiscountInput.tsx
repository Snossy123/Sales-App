import { useState } from 'react'
import { amountFromPercent, clampDiscountAmount, percentFromAmount, type DiscountMode } from '../../lib/discount'
import { parseLocalizedNumber } from '../../lib/normalizeDigits'
import { PosMoneyInput } from './PosMoneyInput'

interface DiscountInputProps {
  label?: string
  baseAmount: number
  amount: number
  percent: number
  onChange: (next: { amount: number; percent: number; mode: DiscountMode }) => void
  disabled?: boolean
  compact?: boolean
}

export function DiscountInput({
  label,
  baseAmount,
  amount,
  percent,
  onChange,
  disabled,
  compact = false,
}: DiscountInputProps) {
  const [capNotice, setCapNotice] = useState<string | null>(null)

  const handleAmountChange = (raw: number) => {
    const safeBase = Math.max(0, baseAmount)
    if (raw > safeBase + 0.009) {
      setCapNotice(
        safeBase > 0
          ? `لا يمكن أن يتجاوز الخصم الإجمالي (${safeBase.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م) — تم ضبطه للحد الأقصى.`
          : 'أدخل السعر أولًا قبل إضافة الخصم.',
      )
    } else if (raw < 0) {
      setCapNotice('الخصم لا يمكن أن يكون قيمة سالبة.')
    } else {
      setCapNotice(null)
    }
    const nextAmount = clampDiscountAmount(safeBase, raw)
    onChange({
      amount: nextAmount,
      percent: percentFromAmount(safeBase, nextAmount),
      mode: 'amount',
    })
  }

  const handlePercentChange = (raw: number) => {
    if (raw > 100) {
      setCapNotice('نسبة الخصم لا يمكن أن تتجاوز 100% — تم ضبطها للحد الأقصى.')
    } else if (raw < 0) {
      setCapNotice('نسبة الخصم لا يمكن أن تكون سالبة.')
    } else {
      setCapNotice(null)
    }
    const nextPercent = Math.min(100, Math.max(0, raw))
    const nextAmount = amountFromPercent(baseAmount, nextPercent)
    onChange({
      amount: nextAmount,
      percent: nextPercent,
      mode: 'percent',
    })
  }

  const fields = (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-xs">
        <div>
          {compact ? null : (
            <label className="mb-xs block text-xs text-on-surface-variant">الخصم (ج.م)</label>
          )}
          <PosMoneyInput
            min={0}
            max={baseAmount}
            step="0.01"
            value={amount || ''}
            disabled={disabled}
            onChange={(e) => handleAmountChange(parseLocalizedNumber(e.target.value))}
          />
        </div>
        <div>
          {compact ? null : (
            <label className="mb-xs block text-xs text-on-surface-variant">الخصم (%)</label>
          )}
          <PosMoneyInput
            suffix="%"
            min={0}
            max={100}
            step="0.01"
            value={percent || ''}
            disabled={disabled}
            onChange={(e) => handlePercentChange(parseLocalizedNumber(e.target.value))}
          />
        </div>
      </div>
      {capNotice ? (
        <p role="status" className="text-xs font-medium text-amber-800">
          {capNotice}
        </p>
      ) : null}
    </div>
  )

  if (compact) {
    return fields
  }

  return (
    <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low p-sm">
      {label && <span className="mb-sm block text-sm font-medium text-on-surface">{label}</span>}
      {fields}
    </div>
  )
}
