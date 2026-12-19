import { describe, expect, it } from 'vitest'
import {
  buildReturnDebtSettlementPayload,
  defaultReturnDebtSettlement,
  returnDebtPaidNow,
  validateReturnDebtSettlement,
} from './returnDebtSettlement'

describe('returnDebtSettlement', () => {
  it('collects the full remaining amount for immediate cash', () => {
    const draft = defaultReturnDebtSettlement('2026-12-19', 300)
    expect(returnDebtPaidNow(300, draft)).toBe(300)
    expect(validateReturnDebtSettlement(300, draft, 24).valid).toBe(true)
  })

  it('collects only the down payment for deferred cash and schedules the rest', () => {
    const draft = {
      ...defaultReturnDebtSettlement('2026-12-19', 300),
      cashSchedule: 'month_1' as const,
      downPayment: 50,
    }
    expect(returnDebtPaidNow(300, draft)).toBe(50)
    expect(validateReturnDebtSettlement(300, draft, 24).valid).toBe(true)

    const payload = buildReturnDebtSettlementPayload(draft, 300)
    expect(payload.settlement_term).toBe('cash')
    expect(payload.cash_schedule).toBe('month_1')
    expect(payload.down_payment).toBe(50)
  })

  it('collects the installment down payment and computes the remaining count', () => {
    const draft = {
      ...defaultReturnDebtSettlement('2026-12-19', 300),
      settlementTerm: 'installment' as const,
      downPayment: 40,
      installmentAmount: 40,
      intervalType: 'weekly' as const,
      firstDueDate: '2026-12-26',
    }
    expect(returnDebtPaidNow(300, draft)).toBe(40)
    const result = validateReturnDebtSettlement(300, draft, 24)
    expect(result.valid).toBe(true)
    expect(result.installmentCount).toBe(7)

    const payload = buildReturnDebtSettlementPayload(draft, 300)
    expect(payload.settlement_term).toBe('installment')
    expect(payload.down_payment).toBe(40)
    expect(payload.installment_count).toBe(7)
    expect(payload.interval_type).toBe('weekly')
  })

  it('rejects an installment down payment that covers the remaining debt', () => {
    const draft = {
      ...defaultReturnDebtSettlement('2026-12-19', 300),
      settlementTerm: 'installment' as const,
      downPayment: 300,
      installmentAmount: 10,
      firstDueDate: '2027-01-19',
    }
    const result = validateReturnDebtSettlement(300, draft, 24)
    expect(result.valid).toBe(false)
    expect(result.errors.some((error) => error.includes('المقدم'))).toBe(true)
  })

  it('rejects a custom cash schedule whose items do not match the remainder', () => {
    const draft = {
      ...defaultReturnDebtSettlement('2026-12-19', 300),
      cashSchedule: 'custom' as const,
      downPayment: 0,
      cashScheduleItems: [{ amount: 100, dueDate: '2027-01-19' }],
    }
    const result = validateReturnDebtSettlement(300, draft, 24)
    expect(result.valid).toBe(false)
    expect(result.errors.some((error) => error.includes('مجموع الأقساط'))).toBe(true)
  })
})
