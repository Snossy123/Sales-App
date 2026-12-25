import { describe, expect, it } from 'vitest'
import type { SalesInvoice } from '../api/types'
import { installmentRemainingAmount, reconcileContractLedger } from './customerContracts'
import { reviewStatusForBadge, reviewStatusLabel } from './sales'

describe('Blocker 5: returned-before-review labels and installment remaining', () => {
  it('labels cancelled review_status accurately instead of falling back to pending', () => {
    expect(reviewStatusLabel('cancelled')).toBe('مغلقة (استرجاع/إلغاء)')
    expect(reviewStatusForBadge('cancelled')).toBe('cancelled')
  })

  it('reports zero remaining for cancelled installments and returned contract ledger', () => {
    const cancelledItem = {
      id: 1,
      sales_invoice_id: 214,
      due_date: '2026-12-30',
      amount: 1200,
      paid_amount: 0,
      status: 'cancelled',
    }
    expect(installmentRemainingAmount(cancelledItem)).toBe(0)

    const inv: SalesInvoice = {
      id: 214,
      invoice_date: '2026-12-01',
      total: 7100,
      paid_amount: 500,
      balance_due: 6600,
      payment_term: 'installment',
      payment_status: 'partial',
      review_status: 'pending',
      contract_status: 'returned',
      customer_id: 1,
      installment_items: [cancelledItem],
      payment_transactions: [],
    }
    const ledger = reconcileContractLedger(inv)
    expect(ledger.confirmedOutstanding).toBe(0)
    expect(ledger.confirmedOverdue).toBe(0)
  })
})
