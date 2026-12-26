import { describe, expect, it } from 'vitest'
import { calculateDayFractionAmount, getPayrollPeriod } from './payrollPeriod'

describe('HRM payroll period and deduction fractions', () => {
  it('defaults to 21st -> 20th in local timezone with zero UTC shift', () => {
    expect(getPayrollPeriod(21, new Date(2026, 11, 26))).toEqual({
      start: '2026-12-21',
      end: '2027-01-20',
    })
    expect(getPayrollPeriod(21, new Date(2026, 11, 10))).toEqual({
      start: '2026-11-21',
      end: '2026-12-20',
    })
  })

  it('calculates quarter, half, and full day deductions from salary / 30', () => {
    expect(calculateDayFractionAmount(9000, 'quarter_day')).toBe(75)
    expect(calculateDayFractionAmount(9000, 'half_day')).toBe(150)
    expect(calculateDayFractionAmount(9000, 'full_day')).toBe(300)
    expect(calculateDayFractionAmount(9000, 'fixed')).toBeNull()
  })
})
