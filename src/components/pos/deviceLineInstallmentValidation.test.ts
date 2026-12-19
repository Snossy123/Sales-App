import { describe, expect, it } from 'vitest'
import { createDeviceLine, validateInstallmentLine, type DeviceLineDraft } from './DeviceLineCard'

function installmentLine(overrides: Partial<DeviceLineDraft> = {}): DeviceLineDraft {
  return {
    ...createDeviceLine(8100, undefined, { contractDate: '2026-12-19', minDownPercent: 10 }),
    paymentTerm: 'installment',
    unitPrice: 8100,
    discountAmount: 0,
    downPayment: 1000,
    installmentAmount: 1000,
    ...overrides,
  }
}

describe('validateInstallmentLine', () => {
  it('rejects a negative down payment', () => {
    const result = validateInstallmentLine(installmentLine({ downPayment: -500 }), 10, 24)
    expect(result.valid).toBe(false)
    expect(result.errors.some((error) => error.includes('سالب'))).toBe(true)
  })

  it('rejects a negative or zero installment amount', () => {
    expect(validateInstallmentLine(installmentLine({ installmentAmount: -100 }), 10, 24).valid).toBe(false)
    expect(validateInstallmentLine(installmentLine({ installmentAmount: 0 }), 10, 24).valid).toBe(false)
  })

  it('rejects a down payment greater than the net total', () => {
    const result = validateInstallmentLine(installmentLine({ downPayment: 9000 }), 10, 24)
    expect(result.valid).toBe(false)
    expect(result.errors.some((error) => error.includes('المقدم'))).toBe(true)
  })

  it('rejects a computed installment count above the documented maximum', () => {
    const result = validateInstallmentLine(
      installmentLine({ downPayment: 810, installmentAmount: 100 }),
      10,
      24,
    )
    expect(result.valid).toBe(false)
    expect(result.errors.some((error) => error.includes('الأقصى'))).toBe(true)
  })
})
