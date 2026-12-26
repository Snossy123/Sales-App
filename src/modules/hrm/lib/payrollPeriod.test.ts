import { describe, expect, it } from 'vitest'
import {
  calculateDayFractionAmount,
  formatArabicMonthYear,
  getCalendarMonthPeriod,
  getPayrollPeriod,
} from './payrollPeriod'

describe('HRM payroll period and deduction fractions', () => {
  it('defaults to full calendar month (01 -> end of month) with zero UTC shift', () => {
    expect(getPayrollPeriod(undefined, new Date(2026, 11, 26))).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
    })
    expect(getCalendarMonthPeriod(2026, 2)).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    })
    expect(formatArabicMonthYear(2026, 12)).toBe('ديسمبر 2026')
  })

  it('still supports explicit custom cycle start day when configured', () => {
    expect(getPayrollPeriod(21, new Date(2026, 11, 26))).toEqual({
      start: '2026-12-21',
      end: '2027-01-20',
    })
  })

  it('calculates quarter, half, and full day deductions from salary / 30', () => {
    expect(calculateDayFractionAmount(9000, 'quarter_day')).toBe(75)
    expect(calculateDayFractionAmount(9000, 'half_day')).toBe(150)
    expect(calculateDayFractionAmount(9000, 'full_day')).toBe(300)
    expect(calculateDayFractionAmount(9000, 'fixed')).toBeNull()
  })
})
