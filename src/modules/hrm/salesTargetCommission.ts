import type { HrmUserSalesTarget } from '../../api/types'
import { formatAccountingMoney } from '../../lib/format'

export function salesTargetCommissionLabel(target: HrmUserSalesTarget): string {
  if ((target.commission_type ?? 'percent') === 'fixed') {
    return target.commission_amount != null ? formatAccountingMoney(target.commission_amount) : '—'
  }
  return target.commission_percent != null ? `${target.commission_percent}%` : '—'
}

export function salesTargetEarnedLabel(target: HrmUserSalesTarget): string {
  const earned = Number(target.commission_earned ?? 0)
  const achieved = Number(target.achieved_count ?? 0)
  const count = Number(target.target_count ?? 0)

  if ((target.commission_type ?? 'percent') === 'fixed' && count > 0 && achieved < count) {
    return `${formatAccountingMoney(0)} (عند التحقيق)`
  }

  return formatAccountingMoney(earned)
}

export function formatTargetDate(value?: string | null): string {
  if (!value) return '—'
  return String(value).slice(0, 10)
}
