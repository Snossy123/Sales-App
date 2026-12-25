import { describe, expect, it } from 'vitest'
import type { AuthUser, SalesInvoice } from '../api/types'
import {
  canCancelContract,
  canConvertContractToProblems,
  canExchangeContract,
  canRejectContract,
  canReturnContract,
  canSupportContract,
} from './contractCases'
import {
  installmentStatusLabel,
  normalizeInstallmentStatus,
  reconcileContractLedger,
} from './customerContracts'
import { SERIAL_DIGITS_ONLY_ERROR, validateNewSerial } from './serialValidation'

const adminUser: AuthUser = {
  id: 1,
  organization_id: 1,
  name: 'Admin',
  email: 'admin@test.local',
  roles: [{ id: 1, name: 'Admin' }],
  permissions: ['review.reject', 'contract_cases.manage'],
}

function returnedInvoice(overrides: Partial<SalesInvoice> = {}): SalesInvoice {
  return {
    id: 99,
    invoice_date: '2026-12-01',
    total: 5000,
    paid_amount: 1000,
    balance_due: 4000,
    payment_term: 'installment',
    payment_status: 'partial',
    review_status: 'approved',
    contract_status: 'returned',
    customer_id: 10,
    ...overrides,
  }
}

describe('validateNewSerial', () => {
  it('rejects ABC123 with Arabic digits-only error', () => {
    expect(validateNewSerial('ABC123', { required: true })).toBe(SERIAL_DIGITS_ONLY_ERROR)
    expect(validateNewSerial('ABC123', { required: false })).toBe(SERIAL_DIGITS_ONLY_ERROR)
  })

  it('accepts Western and Arabic-Indic digits', () => {
    expect(validateNewSerial('356123456789012', { required: true })).toBeNull()
    expect(validateNewSerial('٣٥٦١٢٣', { required: true })).toBeNull()
  })

  it('enforces required flag', () => {
    expect(validateNewSerial('', { required: true })).toBe('السريال مطلوب')
    expect(validateNewSerial('', { required: false })).toBeNull()
  })
})

describe('returned contract action locks', () => {
  it('blocks reject/convert/exchange/return/support/cancel when contract is returned', () => {
    const inv = returnedInvoice({ review_status: 'pending' })
    expect(canRejectContract(adminUser, inv)).toBe(false)
    expect(canConvertContractToProblems(adminUser, inv)).toBe(false)
    expect(canExchangeContract(adminUser, inv)).toBe(false)
    expect(canReturnContract(adminUser, inv)).toBe(false)
    expect(canSupportContract(adminUser, inv)).toBe(false)
    expect(canCancelContract(adminUser, inv)).toBe(false)

    const approvedInv = returnedInvoice({ review_status: 'approved' })
    expect(canReturnContract(adminUser, approvedInv)).toBe(false)
    expect(canExchangeContract(adminUser, approvedInv)).toBe(false)
    expect(canSupportContract(adminUser, approvedInv)).toBe(false)
    expect(canCancelContract(adminUser, approvedInv)).toBe(false)
  })
})

describe('cancelled and suspended installments on returned contract', () => {
  it('labels cancelled and suspended installments accurately, never upcoming', () => {
    expect(normalizeInstallmentStatus('cancelled', '2099-01-01')).toBe('cancelled')
    expect(installmentStatusLabel('cancelled', '2099-01-01')).toBe('ملغي')
    expect(installmentStatusLabel('pending', '2099-01-01', { suspended_at: '2026-12-25T10:00:00Z' })).toBe('موقوف')
  })

  it('excludes cancelled and suspended items from active outstanding and overdue totals', () => {
    const inv = returnedInvoice({
      installment_items: [
        {
          id: 1,
          sales_invoice_id: 99,
          due_date: '2020-01-01',
          amount: 1000,
          paid_amount: 0,
          status: 'cancelled',
        },
        {
          id: 2,
          sales_invoice_id: 99,
          due_date: '2099-01-01',
          amount: 1500,
          paid_amount: 0,
          status: 'pending',
          suspended_at: '2026-12-25T10:00:00Z',
        },
      ],
      payment_transactions: [],
    })
    const ledger = reconcileContractLedger(inv)
    expect(ledger.confirmedOutstanding).toBe(0)
    expect(ledger.confirmedOverdue).toBe(0)
  })
})
