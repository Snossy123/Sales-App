import { describe, expect, it } from 'vitest'
import type { SalesInvoice } from '../api/types'
import {
  assertPaymentVerification,
  buildContractSummary,
  getInstallmentItems,
  installmentStatusLabel,
  ownershipTransferInstallmentSummary,
  reconcileContractLedger,
  splitOwnershipTransferInstallmentItems,
} from './customerContracts'

describe('installmentStatusLabel', () => {
  it('returns تم نقل ملكية when ownership_transferred_at is set', () => {
    expect(
      installmentStatusLabel('pending', '2026-01-01', {
        ownership_transferred_at: '2026-11-01T10:00:00Z',
      }),
    ).toBe('تم نقل ملكية')
  })

  it('returns تم نقل ملكية when is_ownership_transferred is true', () => {
    expect(
      installmentStatusLabel('paid', '2026-01-01', {
        is_ownership_transferred: true,
      }),
    ).toBe('تم نقل ملكية')
  })

  it('prefers ownership transfer over suspended', () => {
    expect(
      installmentStatusLabel('pending', '2026-01-01', {
        is_suspended: true,
        ownership_transferred_at: '2026-11-01T10:00:00Z',
      }),
    ).toBe('تم نقل ملكية')
  })

  it('labels unpaid future installments as قادم', () => {
    expect(installmentStatusLabel('pending', isoOffset(30))).toBe('قادم')
  })
})

function isoOffset(days: number): string {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function invoice(extras: Partial<SalesInvoice>): SalesInvoice {
  return {
    id: 1,
    invoice_date: '2026-09-01',
    total: extras.total ?? 2000,
    paid_amount: extras.paid_amount ?? 500,
    balance_due: extras.balance_due ?? 1500,
    payment_term: extras.payment_term ?? 'installment',
    payment_status: extras.payment_status ?? 'partial',
    customer_id: 10,
    lines: extras.lines ?? [],
    ...extras,
  }
}

describe('splitOwnershipTransferInstallmentItems', () => {
  it('previews both fee and carried installments when a transfer contract becomes the source', () => {
    const source = invoice({
      contract_kind: 'ownership_transfer',
      installment_plans: [
        {
          id: 1, installment_count: 1, down_payment: 0, transfer_origin: 'ownership_transfer_fee',
          items: [{ id: 1, due_date: '2026-12-12', amount: 200, paid_amount: 50, status: 'pending' }],
        },
        {
          id: 2, installment_count: 1, down_payment: 0, transfer_origin: 'transferred_balance',
          items: [{ id: 2, due_date: '2027-01-05', amount: 270, paid_amount: 0, status: 'pending' }],
        },
      ],
    })

    expect(ownershipTransferInstallmentSummary(source)).toEqual({ paidCount: 1, remaining: 420 })
  })

  it('splits transferred_balance vs ownership_transfer_fee plans', () => {
    const feeItem = {
      id: 1,
      due_date: '2026-10-01',
      amount: 200,
      paid_amount: 0,
      status: 'pending' as const,
    }
    const balanceItem = {
      id: 2,
      due_date: '2026-11-01',
      amount: 800,
      paid_amount: 0,
      status: 'pending' as const,
    }
    const result = splitOwnershipTransferInstallmentItems(
      invoice({
        installment_plans: [
          {
            id: 10,
            down_payment: 0,
            installment_count: 1,
            transfer_origin: 'ownership_transfer_fee',
            items: [feeItem],
          },
          {
            id: 11,
            down_payment: 0,
            installment_count: 1,
            transfer_origin: 'transferred_balance',
            sales_invoice_line_id: null,
            items: [balanceItem],
          },
        ],
      }),
    )

    expect(result.feeItems).toEqual([feeItem])
    expect(result.transferredBalanceItems).toEqual([balanceItem])
  })

  it('falls back missing transfer_origin to fees', () => {
    const feeLikeItem = {
      id: 3,
      due_date: '2026-10-01',
      amount: 150,
      paid_amount: 0,
      status: 'pending' as const,
    }
    const result = splitOwnershipTransferInstallmentItems(
      invoice({
        installment_plans: [
          {
            id: 12,
            down_payment: 0,
            installment_count: 1,
            items: [feeLikeItem],
          },
        ],
      }),
    )

    expect(result.feeItems).toEqual([feeLikeItem])
    expect(result.transferredBalanceItems).toEqual([])
  })

  it('keeps invoice-level transferred_balance plan with null line id', () => {
    const balanceItem = {
      id: 4,
      due_date: '2026-12-01',
      amount: 900,
      paid_amount: 0,
      status: 'pending' as const,
    }
    const result = splitOwnershipTransferInstallmentItems(
      invoice({
        lines: [
          {
            id: 1,
            unit_price: 100,
            line_total: 100,
            payment_term: 'cash',
          },
        ],
        installment_plans: [
          {
            id: 13,
            down_payment: 0,
            installment_count: 1,
            sales_invoice_line_id: null,
            transfer_origin: 'transferred_balance',
            items: [balanceItem],
          },
        ],
      }),
    )

    expect(result.transferredBalanceItems).toEqual([balanceItem])
    expect(result.feeItems).toEqual([])
  })
})

describe('ownershipTransferInstallmentSummary', () => {
  it('uses generated installment items when present', () => {
    const summary = ownershipTransferInstallmentSummary(
      invoice({
        balance_due: 0,
        lines: [
          {
            id: 1,
            unit_price: 2000,
            line_total: 2000,
            payment_term: 'installment',
            installment_plan: {
              id: 11,
              down_payment: 500,
              installment_count: 3,
              items: [
                {
                  id: 101,
                  due_date: '2026-10-01',
                  amount: 500,
                  paid_amount: 500,
                  status: 'paid',
                },
                {
                  id: 102,
                  due_date: '2026-11-01',
                  amount: 500,
                  paid_amount: 0,
                  status: 'pending',
                },
                {
                  id: 103,
                  due_date: '2026-12-01',
                  amount: 500,
                  paid_amount: 0,
                  status: 'pending',
                },
              ],
            },
          },
        ],
      }),
    )

    expect(summary.paidCount).toBe(1)
    expect(summary.remaining).toBe(1000)
  })

  it('falls back to balance_due when the plan has no items', () => {
    const summary = ownershipTransferInstallmentSummary(
      invoice({
        balance_due: 1500,
        lines: [
          {
            id: 1,
            unit_price: 2000,
            line_total: 2000,
            payment_term: 'installment',
            installment_plan: {
              id: 11,
              down_payment: 500,
              installment_count: 3,
              items: [],
            },
          },
        ],
      }),
    )

    expect(summary.paidCount).toBe(0)
    expect(summary.remaining).toBe(1500)
  })

  it('falls back to financed amount when items and balance_due are missing', () => {
    const summary = ownershipTransferInstallmentSummary(
      invoice({
        total: 2000,
        balance_due: 0,
        lines: [
          {
            id: 1,
            unit_price: 2000,
            line_total: 2000,
            payment_term: 'installment',
            installment_plan: {
              id: 11,
              down_payment: 500,
              installment_count: 3,
            },
          },
        ],
      }),
    )

    expect(summary.paidCount).toBe(0)
    expect(summary.remaining).toBe(1500)
  })
})

describe('reconcileContractLedger', () => {
  const contract = invoice({
    total: 17500,
    paid_amount: 9500,
    balance_due: 8000,
    payment_term: 'installment',
    lines: [
      {
        id: 2,
        quantity: 5,
        unit_price: 3500,
        payment_term: 'installment',
        installment_plan: {
          id: 1,
          down_payment: 5500,
          installment_count: 2,
          items: [
            {
              id: 1,
              installment_number: 1,
              due_date: '2026-01-15',
              amount: 2000,
              paid_amount: 2000,
              status: 'paid',
            },
            {
              id: 2,
              installment_number: 2,
              due_date: '2026-02-14',
              amount: 2000,
              paid_amount: 2000,
              status: 'paid',
            },
          ],
        },
      },
    ],
    payment_transactions: [
      {
        id: 1,
        installment_item_id: 1,
        amount: 2000,
        status: 'active',
        payment_method: 'cash',
        paid_at: '2026-05-01T10:00:00Z',
      },
    ],
  })

  it('covers installment 1 once and leaves installment 2 as legacy', () => {
    const ledger = reconcileContractLedger(contract)

    expect(ledger.confirmedInstallmentPaid).toBe(2000)
    expect(ledger.legacyCredit).toBe(2000)
    expect(ledger.legacyCredits).toEqual([
      expect.objectContaining({ installmentItemId: 2, amount: 2000 }),
    ])
    expect(ledger.confirmedPayments).toHaveLength(1)
  })

  it('does not treat the down payment as a confirmed transaction', () => {
    const ledger = reconcileContractLedger(contract)

    expect(ledger.downPayment).toBe(5500)
    expect(ledger.downPaymentConfirmed).toBe(0)
    expect(ledger.downPaymentUnverified).toBe(5500)
  })

  it('excludes the legacy credit from outstanding and overdue', () => {
    const ledger = reconcileContractLedger(contract)

    expect(ledger.confirmedOutstanding).toBe(2000)
    expect(ledger.confirmedOverdue).toBe(2000)
  })

  it('applies an unlinked payment to the down payment only', () => {
    const ledger = reconcileContractLedger(
      invoice({
        ...contract,
        payment_transactions: [
          ...(contract.payment_transactions ?? []),
          {
            id: 2,
            amount: 6000,
            status: 'active',
            paid_at: '2026-04-11T09:00:00Z',
          },
        ],
      }),
    )

    expect(ledger.confirmedInstallmentPaid).toBe(2000)
    expect(ledger.downPaymentConfirmed).toBe(5500)
    expect(ledger.unallocated).toBe(500)
    expect(ledger.legacyCredit).toBe(2000)
  })

  it('rejects a second receipt that would exceed the legacy gap', () => {
    expect(() =>
      assertPaymentVerification(contract, {
        action: 'record',
        installmentItemId: 2,
        amount: 2001,
        paymentMethod: 'cash',
        paidAt: '2026-06-01T10:00:00',
        collectorUserId: 4,
      }),
    ).toThrow('المبلغ أكبر من السجل غير المؤكد')
  })

  it('accepts a receipt that matches the legacy gap exactly', () => {
    expect(
      assertPaymentVerification(contract, {
        action: 'record',
        installmentItemId: 2,
        amount: 2000,
        paymentMethod: 'cash',
        paidAt: '2026-06-01T10:00:00',
        collectorUserId: 4,
      }).amount,
    ).toBe(2000)
  })

  it('counts one shared service-combiner plan once', () => {
    const plan = {
      id: 9,
      sales_invoice_line_id: null,
      down_payment: 400,
      installment_count: 3,
      installment_amount: 200,
      items: [
        { id: 1, due_date: isoOffset(-10), amount: 200, paid_amount: 0, status: 'pending' as const },
        { id: 2, due_date: isoOffset(20), amount: 200, paid_amount: 0, status: 'pending' as const },
        { id: 3, due_date: isoOffset(50), amount: 150, paid_amount: 0, status: 'pending' as const },
      ],
    }
    const contract = invoice({
      total: 950,
      paid_amount: 0,
      balance_due: 550,
      payment_term: 'installment',
      installment_plan: plan,
      lines: [325, 150, 150, 325].map((price, index) => ({
        id: index + 1,
        unit_price: price,
        line_total: price,
        payment_term: 'installment' as const,
        service_id: index + 1,
      })),
    })

    const summary = buildContractSummary(contract)
    const ledger = reconcileContractLedger(contract)

    expect(summary.downPayment).toBe(400)
    expect(summary.installmentCount).toBe(3)
    expect(getInstallmentItems(contract)).toHaveLength(3)
    expect(ledger.confirmedOutstanding).toBe(550)
    expect(ledger.confirmedOverdue).toBe(200)
  })

  it('keeps the cash partial down payment visible with the deferred schedule', () => {
    const contract = invoice({
      payment_term: 'cash',
      total: 6800,
      paid_amount: 3000,
      balance_due: 3800,
      lines: [
        {
          id: 1,
          unit_price: 6800,
          line_total: 6800,
          payment_term: 'cash',
          cash_schedule: 'month_2',
          installment_plan: {
            id: 4,
            sales_invoice_line_id: 1,
            down_payment: 3000,
            installment_count: 2,
            items: [
              { id: 41, due_date: '2026-12-14', amount: 1900, paid_amount: 0, status: 'pending' },
              { id: 42, due_date: '2027-01-14', amount: 1900, paid_amount: 0, status: 'pending' },
            ],
          },
        },
      ],
    })

    const summary = buildContractSummary(contract)

    expect(summary.downPayment).toBe(3000)
    expect(summary.installmentCount).toBe(2)
  })

  it('still adds separate per-line installment plans', () => {
    const contract = invoice({
      payment_term: 'installment',
      lines: [
        {
          id: 1,
          unit_price: 400,
          line_total: 400,
          payment_term: 'installment',
          installment_plan: {
            id: 1,
            sales_invoice_line_id: 1,
            down_payment: 80,
            installment_count: 2,
            items: [
              { id: 11, due_date: isoOffset(10), amount: 160, paid_amount: 0, status: 'pending' },
              { id: 12, due_date: isoOffset(40), amount: 160, paid_amount: 0, status: 'pending' },
            ],
          },
        },
        {
          id: 2,
          unit_price: 600,
          line_total: 600,
          payment_term: 'installment',
          installment_plan: {
            id: 2,
            sales_invoice_line_id: 2,
            down_payment: 100,
            installment_count: 2,
            items: [
              { id: 21, due_date: isoOffset(10), amount: 250, paid_amount: 0, status: 'pending' },
              { id: 22, due_date: isoOffset(40), amount: 250, paid_amount: 0, status: 'pending' },
            ],
          },
        },
      ],
    })

    const summary = buildContractSummary(contract)

    expect(summary.downPayment).toBe(180)
    expect(summary.installmentCount).toBe(4)
    expect(getInstallmentItems(contract)).toHaveLength(4)
  })

  it('rejects linking a transaction that is already allocated', () => {
    expect(() =>
      assertPaymentVerification(contract, {
        action: 'link',
        installmentItemId: 2,
        paymentTransactionId: 1,
      }),
    ).toThrow('السند مرتبط بقسط بالفعل')
  })

  it('reconciles active_installment_allocations using principal without leaking into down payment', () => {
    const ledger = reconcileContractLedger(
      invoice({
        ...contract,
        payment_transactions: [
          {
            id: 10,
            installment_item_id: null,
            amount: 2650,
            status: 'active',
            paid_at: '2026-05-01T10:00:00Z',
            active_installment_allocations: [
              { id: 101, installment_item_id: 1, principal: 2000, late_fee: 150 },
              { id: 102, installment_item_id: 2, principal: 500, late_fee: 0 },
            ],
          },
          {
            id: 11,
            refund_of_id: 10,
            amount: 2650,
            status: 'active',
            paid_at: '2026-05-02T10:00:00Z',
          },
        ],
      }),
    )

    expect(ledger.confirmedInstallmentPaid).toBe(2500)
    expect(ledger.downPaymentConfirmed).toBe(0)
    expect(ledger.unallocated).toBe(0)
    expect(ledger.confirmedOutstanding).toBe(1500)
    expect(ledger.legacyCredit).toBe(1500)
    expect(ledger.legacyCredits).toEqual([
      expect.objectContaining({ installmentItemId: 2, amount: 1500 }),
    ])
  })

  it('excludes voided, void, and refunded payment transactions from confirmed ledger totals', () => {
    const ledger = reconcileContractLedger(
      invoice({
        ...contract,
        payment_transactions: [
          {
            id: 20,
            installment_item_id: 1,
            amount: 2000,
            status: 'voided',
            paid_at: '2026-05-01T10:00:00Z',
          },
          {
            id: 21,
            installment_item_id: 2,
            amount: 2000,
            status: 'void',
            paid_at: '2026-05-01T10:00:00Z',
          },
          {
            id: 22,
            amount: 5500,
            status: 'refunded',
            paid_at: '2026-05-01T10:00:00Z',
          },
        ],
      }),
    )

    expect(ledger.confirmedPayments).toHaveLength(0)
    expect(ledger.confirmedInstallmentPaid).toBe(0)
    expect(ledger.downPaymentConfirmed).toBe(0)
    expect(ledger.downPaymentUnverified).toBe(5500)
    expect(ledger.unallocated).toBe(0)
    expect(ledger.confirmedOutstanding).toBe(4000)
    expect(ledger.legacyCredit).toBe(4000)
  })
})

describe('planned installments before items exist', () => {
  it('builds the printed schedule from the plan when items are not generated yet', () => {
    const invoice = {
      id: 9,
      invoice_date: '2026-12-19',
      total: 8150,
      paid_amount: 1050,
      balance_due: 7100,
      payment_term: 'installment',
      payment_status: 'partial',
      customer_id: 1,
      payment_transactions: [{ id: 1, amount: 1050, status: 'completed', paid_at: '2026-12-19' }],
      lines: [
        {
          id: 1,
          line_total: 8100,
          unit_price: 8100,
          payment_term: 'installment',
          installment_plan: {
            id: 3,
            sales_invoice_line_id: 1,
            down_payment: 1000,
            installment_count: 8,
            installment_amount: 1000,
            interval_type: 'monthly',
            first_due_date: '2027-01-31',
            items: [],
          },
        },
      ],
    } as SalesInvoice

    const items = getInstallmentItems(invoice)
    expect(items).toHaveLength(8)
    expect(items.map((item) => item.due_date)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
      '2027-06-30',
      '2027-07-31',
      '2027-08-31',
    ])
    expect(items.map((item) => Number(item.amount))).toEqual([1000, 1000, 1000, 1000, 1000, 1000, 1000, 100])

    const ledger = reconcileContractLedger(invoice)
    expect(ledger.confirmedOutstanding).toBe(7100)
    expect(ledger.downPaymentConfirmed).toBe(1000)
  })
})

describe('getInstallmentItems after return debt settlement', () => {
  it('includes invoice-level return debt items alongside closed line installments', () => {
    const closedLineItem = {
      id: 11,
      due_date: '2026-10-01',
      amount: 200,
      paid_amount: 200,
      status: 'paid' as const,
    }
    const returnDebtItem = {
      id: 91,
      due_date: '2027-01-01',
      amount: 150,
      paid_amount: 0,
      status: 'pending' as const,
    }
    const linePlan = {
      id: 10,
      sales_invoice_line_id: 1,
      down_payment: 0,
      installment_count: 1,
      items: [closedLineItem],
    }
    const returnPlan = {
      id: 20,
      sales_invoice_line_id: null,
      down_payment: 0,
      installment_count: 1,
      items: [returnDebtItem],
    }
    const contract = invoice({
      payment_term: 'installment',
      lines: [
        {
          id: 1,
          unit_price: 800,
          line_total: 800,
          payment_term: 'installment',
          installment_plan: linePlan,
        },
      ],
      installment_plans: [linePlan, returnPlan],
    })

    expect(getInstallmentItems(contract).map((item) => item.id)).toEqual([11, 91])
  })

  it('returns return debt items for an original cash contract', () => {
    const returnDebtItem = {
      id: 92,
      due_date: '2027-02-01',
      amount: 300,
      paid_amount: 0,
      status: 'pending' as const,
    }
    const contract = invoice({
      payment_term: 'cash',
      lines: [
        {
          id: 1,
          unit_price: 800,
          line_total: 800,
          payment_term: 'cash',
        },
      ],
      installment_plans: [
        {
          id: 21,
          sales_invoice_line_id: null,
          down_payment: 0,
          installment_count: 1,
          items: [returnDebtItem],
        },
      ],
    })

    expect(getInstallmentItems(contract).map((item) => item.id)).toEqual([92])
  })

  it('does not count return refund disbursements (contract_disbursement) as unconfirmed down payment', () => {
    const ledger = reconcileContractLedger(
      invoice({
        total: 3000,
        paid_amount: 1000,
        balance_due: 0,
        contract_status: 'returned',
        lines: [
          {
            id: 1,
            unit_price: 3000,
            line_total: 3000,
            payment_term: 'installment',
            installment_plan: {
              id: 30,
              down_payment: 1000,
              installment_count: 2,
              items: [
                { id: 301, due_date: '2027-01-01', amount: 1000, paid_amount: 0, status: 'cancelled' },
                { id: 302, due_date: '2027-02-01', amount: 1000, paid_amount: 0, status: 'cancelled' },
              ],
            },
          },
        ],
        payment_transactions: [
          { id: 1, amount: 1000, status: 'active', payment_source: 'down_payment', paid_at: '2026-12-19T10:00:00Z' },
          { id: 2, amount: 50, status: 'active', payment_source: 'pos_cash', notes: 'رسوم التركيب', paid_at: '2026-12-19T10:00:00Z' },
          { id: 502, amount: -600, status: 'active', payment_source: 'contract_disbursement', paid_at: '2026-12-31T16:34:00Z' },
        ],
      }),
    )

    expect(ledger.downPaymentConfirmed).toBe(1000)
    expect(ledger.downPaymentUnverified).toBe(0)
    expect(ledger.confirmedOutstanding).toBe(0)
  })

  it('marks all 6 planned upcoming installments as cancelled and remaining 0 when returned before review', () => {
    const returnedBeforeReview = invoice({
      total: 7290,
      paid_amount: 0,
      balance_due: 0,
      contract_status: 'returned',
      review_status: 'cancelled',
      lines: [
        {
          id: 1,
          unit_price: 7290,
          line_total: 7290,
          payment_term: 'installment',
          installment_plan: {
            id: 90,
            sales_invoice_line_id: 1,
            down_payment: 0,
            installment_count: 6,
            installment_amount: 1215,
            interval_type: 'monthly',
            first_due_date: '2027-01-31',
            items: [],
          },
        },
      ],
      payment_transactions: [],
    })

    const items = getInstallmentItems(returnedBeforeReview)
    expect(items).toHaveLength(6)
    expect(items.every((item) => item.status === 'cancelled')).toBe(true)
    const ledger = reconcileContractLedger(returnedBeforeReview)
    expect(ledger.confirmedOutstanding).toBe(0)
    expect(ledger.confirmedOverdue).toBe(0)
  })

  it('preserves historically paid items and cancels unpaid stale items on a returned contract', () => {
    const returnedWithStale = invoice({
      total: 8505,
      paid_amount: 1215,
      balance_due: 0,
      contract_status: 'returned',
      lines: [
        {
          id: 1,
          unit_price: 8505,
          line_total: 8505,
          payment_term: 'installment',
          installment_plan: {
            id: 91,
            sales_invoice_line_id: 1,
            down_payment: 0,
            installment_count: 7,
            items: [
              { id: 1, due_date: '2026-11-30', amount: 1215, paid_amount: 1215, status: 'paid' },
              { id: 2, due_date: '2027-01-31', amount: 1215, paid_amount: 0, status: 'pending' },
              { id: 3, due_date: '2027-02-28', amount: 1215, paid_amount: 0, status: 'pending' },
              { id: 4, due_date: '2027-03-31', amount: 1215, paid_amount: 0, status: 'pending' },
              { id: 5, due_date: '2027-04-30', amount: 1215, paid_amount: 0, status: 'pending' },
              { id: 6, due_date: '2027-05-31', amount: 1215, paid_amount: 0, status: 'pending' },
              { id: 7, due_date: '2027-06-30', amount: 1215, paid_amount: 0, status: 'pending' },
            ],
          },
        },
      ],
      payment_transactions: [],
    })

    const items = getInstallmentItems(returnedWithStale)
    expect(items.filter((item) => item.status === 'paid')).toHaveLength(1)
    expect(items.filter((item) => item.status === 'cancelled')).toHaveLength(6)
    const ledger = reconcileContractLedger(returnedWithStale)
    expect(ledger.confirmedOutstanding).toBe(0)
    expect(ledger.confirmedOverdue).toBe(0)
  })
})
