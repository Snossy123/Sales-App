import { describe, expect, it } from 'vitest'
import type { AuthUser, InstallmentItem, SalesInvoice } from '../api/types'
import { userCanPerform } from './access'
import {
  installmentRemainingAmount,
  installmentStatusLabel,
  reconcileContractLedger,
} from './customerContracts'

function makeUser(roleName: string, permissions: string[]): AuthUser {
  return {
    id: 1,
    organization_id: 1,
    name: 'Test',
    email: 'test@example.com',
    roles: [{ id: 1, name: roleName }],
    permissions,
  }
}

describe('installment discount permissions', () => {
  it('enforces installments.discount strictly even for manager roles', () => {
    const collector = makeUser('Collector', ['installments.view', 'installments.collect'])
    const branchManagerWithoutKey = makeUser('BranchManager', ['installments.view'])
    const branchManagerWithKey = makeUser('BranchManager', ['installments.view', 'installments.discount'])
    const superAdmin = makeUser('Admin', [])

    expect(userCanPerform(collector, 'installments.discount')).toBe(false)
    expect(userCanPerform(branchManagerWithoutKey, 'installments.discount')).toBe(false)
    expect(userCanPerform(branchManagerWithKey, 'installments.discount')).toBe(true)
    expect(userCanPerform(superAdmin, 'installments.discount')).toBe(true)
  })
})

describe('installment discount ledger & labels', () => {
  it('subtracts discount from remaining and distinguishes non-cash closure from cash paid', () => {
    const itemPartial: InstallmentItem = {
      id: 1,
      sequence: 1,
      due_date: '2026-01-01',
      amount: 1000,
      paid_amount: 0,
      discount_amount: 300,
      status: 'partial',
    }
    expect(installmentRemainingAmount(itemPartial)).toBe(700)
    expect(installmentStatusLabel(itemPartial.status, itemPartial.due_date, itemPartial)).toBe('جزئي')

    const itemFullDiscount: InstallmentItem = {
      ...itemPartial,
      discount_amount: 1000,
      status: 'paid',
      closed_by_discount: true,
    }
    expect(installmentRemainingAmount(itemFullDiscount)).toBe(0)
    expect(installmentStatusLabel(itemFullDiscount.status, itemFullDiscount.due_date, itemFullDiscount)).toBe('مسدد بخصم')

    const itemCashAndDiscount: InstallmentItem = {
      ...itemPartial,
      paid_amount: 600,
      discount_amount: 400,
      status: 'paid',
      closed_by_discount: true,
    }
    expect(installmentStatusLabel(itemCashAndDiscount.status, itemCashAndDiscount.due_date, itemCashAndDiscount)).toBe('مغلق بخصم')
  })

  it('reduces outstanding and overdue without inflating confirmed cash paid', () => {
    const invoice = {
      id: 10,
      invoice_number: 'INV-10',
      total: 1000,
      paid_amount: 0,
      installment_discount_total: 350,
      balance_due: 650,
      payment_term: 'installment',
      installment_items: [
        {
          id: 50,
          sequence: 1,
          due_date: '2020-01-01',
          amount: 1000,
          paid_amount: 0,
          discount_amount: 350,
          status: 'partial',
        },
      ],
      payment_transactions: [],
    } as unknown as SalesInvoice

    const ledger = reconcileContractLedger(invoice)
    expect(ledger.confirmedInstallmentPaid).toBe(0)
    expect(ledger.installmentDiscountTotal).toBe(350)
    expect(ledger.confirmedOutstanding).toBe(650)
    expect(ledger.confirmedOverdue).toBe(650)
  })
})
