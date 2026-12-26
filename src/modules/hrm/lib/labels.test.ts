import { describe, expect, it } from 'vitest'
import {
  calculateDeductionDays,
  calculateInclusiveLeaveDays,
  formatLeaveMultiplier,
  hrmLeaveStatusLabel,
  hrmLeaveTypeLabel,
} from './labels'

describe('HRM leave multiplier helpers', () => {
  it('computes inclusive days for single day and multi-day ranges', () => {
    expect(calculateInclusiveLeaveDays('2026-11-01', '2026-11-01')).toBe(1)
    expect(calculateInclusiveLeaveDays('2026-11-02', '2026-11-04')).toBe(3)
    expect(calculateInclusiveLeaveDays('2026-11-05', '2026-11-04')).toBe(0)
    expect(calculateInclusiveLeaveDays('', '2026-11-04')).toBe(0)
  })

  it('computes deduction days from multiplier', () => {
    expect(calculateDeductionDays(1, 0)).toBe(0)
    expect(calculateDeductionDays(3, 1)).toBe(3)
    expect(calculateDeductionDays(1, 2)).toBe(2)
    expect(calculateDeductionDays(3, 0.5)).toBe(1.5)
    expect(calculateDeductionDays(2, -1)).toBe(0)
  })

  it('prefers historical snapshot name over mutated type name', () => {
    expect(
      hrmLeaveTypeLabel(
        { id: 1, leave_type: 'نوع معدل', deduction_multiplier: 3, is_active: false },
        'نوع أصلي',
      ),
    ).toBe('نوع أصلي')
    expect(
      hrmLeaveTypeLabel(
        { id: 1, leave_type: 'إجازة مرضية', deduction_multiplier: 1, is_active: true },
        null,
      ),
    ).toBe('إجازة مرضية')
  })

  it('formats multipliers and Arabic statuses clearly', () => {
    expect(formatLeaveMultiplier(0)).toBe('0 (بدون خصم)')
    expect(formatLeaveMultiplier(1)).toBe('1 (يوم عن كل يوم)')
    expect(formatLeaveMultiplier(2)).toBe('2 (يومان عن كل يوم)')
    expect(hrmLeaveStatusLabel('pending')).toBe('بانتظار الموافقة')
    expect(hrmLeaveStatusLabel('approved')).toBe('معتمدة')
    expect(hrmLeaveStatusLabel('rejected')).toBe('مرفوضة')
    expect(hrmLeaveStatusLabel('cancelled')).toBe('ملغاة')
  })
})
